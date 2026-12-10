import { newId, err, json } from "./db.js";

function cleanCode(value) {
  return String(value || "").trim().toUpperCase();
}

function dateAfterDays(days) {
  const n = Number(days || 0);
  if (!Number.isFinite(n) || n <= 0) return null;
  return new Date(Date.now() + n * 86400000)
    .toISOString()
    .replace("T", " ")
    .replace(/\.\d{3}Z$/, "");
}

export async function ensureCommercialAccount(env, employerId, {refresh=true} = {}) {
  await env.DB.prepare(
    `INSERT OR IGNORE INTO employer_commercial_accounts
     (employer_id, plan_code, status, source)
     VALUES (?, 'free', 'active', 'default')`
  ).bind(employerId).run();

  let ref = await env.DB.prepare(
    "SELECT code FROM employer_referral_codes WHERE employer_id=?"
  ).bind(employerId).first();

  if (!ref) {
    const base = String(employerId).replace(/[^a-zA-Z0-9]/g, "").slice(0, 10).toUpperCase();
    let candidate = `BUI-${base || crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    for (let i = 0; i < 3; i++) {
      try {
        await env.DB.prepare(
          "INSERT INTO employer_referral_codes (employer_id, code) VALUES (?, ?)"
        ).bind(employerId, candidate).run();
        ref = { code: candidate };
        break;
      } catch {
        candidate = `BUI-${crypto.randomUUID().replaceAll('-', '').slice(0, 10).toUpperCase()}`;
      }
    }
  }

  if (ref?.code) {
    try {
      await env.DB.prepare(
        `INSERT OR IGNORE INTO growth_referral_codes
         (id, code, referral_type, target_role, owner_user_id, label, status, created_by)
         VALUES (?, ?, 'employer', 'employer', ?, 'Employer referral link', 'active', ?)`
      ).bind(newId(), ref.code, employerId, employerId).run();
    } catch (e) {
      // v17 remains deployable before the optional v23 growth migration.
    }
  }

  if(refresh) await refreshCommercialAccess(env, employerId);
}

// A Stripe entitlement requires a current, paid/valid billing period. Older rows with
// no known end date must be verified via Restore subscription or a Stripe webhook.
const expiredAccounts = `SELECT a.employer_id FROM employer_commercial_accounts a
  WHERE a.plan_code<>'free' AND (? IS NULL OR a.employer_id=?) AND (
    a.status NOT IN ('active','trial') OR
    (a.access_ends_at IS NOT NULL AND COALESCE(datetime(a.access_ends_at),'')<=datetime('now')) OR
    (a.source IN ('stripe','admin_subscription') AND NOT EXISTS (
      SELECT 1 FROM billing_subscriptions b WHERE b.employer_id=a.employer_id
      AND (a.source='admin_subscription' OR b.plan_code=a.plan_code) AND b.status IN ('active','trialing')
      AND b.current_period_end > unixepoch('now')
    ))
  )`;

// Supports both older Stripe subscription-level billing periods and current
// item-level periods. A failed invoice revokes access immediately. A pending
// first/renewal invoice cannot extend a previously paid period.
export function stripeAccessState(sub,prior=null){
  const itemEnds=(sub.items?.data||[]).map(i=>i.current_period_end).filter(Number.isSafeInteger);
  const dates=[sub.current_period_end,...itemEnds,sub.cancel_at].filter(x=>Number.isSafeInteger(x)&&x>0);
  if(sub.status==='trialing' && Number.isSafeInteger(sub.trial_end)) dates.push(sub.trial_end);
  let periodEnd=dates.length?Math.min(...dates):null;
  let status=sub.status;
  const invoice=sub.latest_invoice;
  if(status==='active'){
    if(sub.pause_collection) status='paused';
    else if(invoice?.status==='uncollectible' || (invoice?.status==='open' && invoice.attempted && Number(invoice.amount_remaining)>0)) status='past_due';
    else if(invoice?.status!=='paid'){
      // Do not extend an existing paid entitlement for a draft/pending invoice.
      if(prior?.status==='active' && Number(prior.current_period_end)>Math.floor(Date.now()/1000) && periodEnd){
        periodEnd=Math.min(periodEnd,Number(prior.current_period_end));
      } else status='unverified';
    }
  }
  if(['active','trialing'].includes(status) && (!periodEnd || periodEnd<=Math.floor(Date.now()/1000))) status='unverified';
  return {status,periodEnd,valid:['active','trialing'].includes(status)};
}

// Best-effort recovery of a legacy/missed-renewal record before expiring access.
// Bound external calls on a request; unverified access is not extended. A later
// webhook or Restore subscription can recover a valid payment.
async function recheckDueStripe(env,employerId){
  if(!env.STRIPE_SECRET_KEY) return;
  const {results}=await env.DB.prepare(`SELECT b.*, a.plan_code AS account_plan FROM billing_subscriptions b
    JOIN employer_commercial_accounts a ON a.employer_id=b.employer_id AND a.source IN ('stripe','admin_subscription') AND (a.source='admin_subscription' OR a.plan_code=b.plan_code)
    WHERE b.status IN ('active','trialing') AND b.employer_id IN (${expiredAccounts}) LIMIT 5`).bind(employerId,employerId).all();
  await Promise.all((results||[]).map(async prior=>{
    const controller=new AbortController(); const timer=setTimeout(()=>controller.abort(),3500);
    try{
      const r=await fetch('https://api.stripe.com/v1/subscriptions/'+encodeURIComponent(prior.stripe_subscription_id)+'?expand%5B%5D=latest_invoice',{headers:{Authorization:'Bearer '+env.STRIPE_SECRET_KEY},signal:controller.signal});
      if(!r.ok) return;
      const sub=await r.json();
      const customer=typeof sub.customer==='string'?sub.customer:sub.customer?.id;
      if(sub.id!==prior.stripe_subscription_id || customer!==prior.stripe_customer_id || sub.metadata?.employer_id!==prior.employer_id || sub.metadata?.plan_code!==prior.plan_code) return;
      const result=stripeAccessState(sub,prior);
      // A newer webhook must not be overwritten by a stale fallback check.
      const change=await env.DB.prepare(`UPDATE billing_subscriptions SET status=?,current_period_end=?,cancel_at_period_end=?,updated_at=CURRENT_TIMESTAMP
        WHERE stripe_subscription_id=? AND status=? AND current_period_end IS ? AND updated_at=?`).bind(result.status,result.periodEnd,sub.cancel_at_period_end?1:0,prior.stripe_subscription_id,prior.status,prior.current_period_end,prior.updated_at).run();
      if(change.meta?.changes && result.valid){
        const endsAt=new Date(result.periodEnd*1000).toISOString().replace('T',' ').replace(/\.\d{3}Z$/,'');
        await applyPlan(env,prior.employer_id,prior.plan_code,{source:'stripe',accessEndsAt:endsAt,description:'Stripe billing period verified on access.'});
      }
    }catch(e){console.warn('Stripe expiry recheck could not complete',String(e?.name||'error'));}
    finally{clearTimeout(timer);}
  }));
}

// Runs on access (including public listings), not just on employer sign-in.
// D1 batch is atomic; only due accounts are changed. Keep existing applications.
export async function refreshExpiredCommercialAccess(env, employerId=null) {
  const due=await env.DB.prepare(`SELECT 1 AS due FROM (${expiredAccounts}) LIMIT 1`).bind(employerId,employerId).first();
  if(!due) return;
  await recheckDueStripe(env,employerId);
  // When a timed complimentary upgrade ends, fall back to the still-paid plan.
  const {results: timed}=await env.DB.prepare(`SELECT a.employer_id FROM employer_commercial_accounts a
    WHERE a.source='admin_subscription' AND a.access_ends_at IS NOT NULL AND datetime(a.access_ends_at)<=datetime('now')
    AND (? IS NULL OR a.employer_id=?)`).bind(employerId,employerId).all();
  for(const a of timed||[]){
    const paid=await validPaidSubscription(env,a.employer_id);
    if(paid) await applyPlan(env,a.employer_id,paid.plan_code,{source:'stripe',accessEndsAt:stripeEnd(paid.current_period_end),description:'Complimentary upgrade ended; paid subscription restored.'});
  }
  const args=[employerId,employerId];
  await env.DB.batch([
    env.DB.prepare(`DELETE FROM job_promotions WHERE employer_id IN (${expiredAccounts})`).bind(...args),
    env.DB.prepare(`UPDATE jobs SET status='paused' WHERE id IN (
      SELECT id FROM (SELECT j.id, ROW_NUMBER() OVER (PARTITION BY j.employer_id ORDER BY
        CASE WHEN EXISTS (SELECT 1 FROM job_urgent_boosts ub WHERE ub.job_id=j.id AND datetime(ub.ends_at)>datetime('now')) THEN 0 ELSE 1 END,
        j.created_at ASC,j.id ASC) AS rn FROM jobs j WHERE j.status='active' AND j.employer_id IN (${expiredAccounts}))
      WHERE rn > (SELECT active_job_limit FROM commercial_plans WHERE code='free')
        AND (SELECT active_job_limit FROM commercial_plans WHERE code='free')>=0
    )`).bind(...args),
    env.DB.prepare(`INSERT INTO commercial_history (id, employer_id,event_type,plan_code,description)
      SELECT lower(hex(randomblob(16))), employer_id,'plan_expired','free','Access ended; account returned to Free. Excess listings paused.' FROM (${expiredAccounts})`).bind(...args),
    env.DB.prepare(`UPDATE employer_commercial_accounts SET plan_code='free',status='active',source='expired',
      access_ends_at=NULL,updated_at=CURRENT_TIMESTAMP WHERE employer_id IN (${expiredAccounts})`).bind(...args)
  ]);
}

export async function refreshCommercialAccess(env, employerId) {
  await refreshExpiredCommercialAccess(env, employerId);
  return env.DB.prepare(`SELECT employer_id AS employerId,plan_code AS planCode,status,
    access_ends_at AS accessEndsAt FROM employer_commercial_accounts WHERE employer_id=?`).bind(employerId).first();
}

// Called after an explicit plan change, including payment failure/cancellation.
async function enforcePlanLimits(env, employerId, planCode) {
  const plan=await env.DB.prepare('SELECT active_job_limit AS total,featured_job_limit AS promoted FROM commercial_plans WHERE code=?').bind(planCode).first();
  if(!plan) return;
  await env.DB.batch([
    env.DB.prepare(`UPDATE jobs SET status='paused' WHERE id IN (
      SELECT id FROM (SELECT j.id,ROW_NUMBER() OVER (ORDER BY
      CASE WHEN EXISTS (SELECT 1 FROM job_urgent_boosts ub WHERE ub.job_id=j.id AND datetime(ub.ends_at)>datetime('now')) THEN 0 ELSE 1 END,
      j.created_at ASC,j.id ASC) AS rn FROM jobs j WHERE j.employer_id=? AND j.status='active') WHERE rn>? AND ?>=0)
      AND EXISTS (SELECT 1 FROM employer_commercial_accounts WHERE employer_id=? AND plan_code=?)`).bind(employerId,plan.total,plan.total,employerId,planCode),
    env.DB.prepare(`DELETE FROM job_promotions WHERE employer_id=? AND (?>=0 AND (job_id NOT IN (SELECT id FROM jobs WHERE employer_id=? AND status='active') OR job_id IN (
      SELECT job_id FROM (SELECT jp.job_id,ROW_NUMBER() OVER (ORDER BY jp.started_at ASC,jp.job_id ASC) AS rn FROM job_promotions jp JOIN jobs j ON j.id=jp.job_id
      WHERE jp.employer_id=? AND j.status='active' AND (jp.ends_at IS NULL OR datetime(jp.ends_at)>datetime('now'))) WHERE rn>?)))
      AND EXISTS (SELECT 1 FROM employer_commercial_accounts WHERE employer_id=? AND plan_code=?)`).bind(employerId,plan.promoted,employerId,employerId,plan.promoted,employerId,planCode)
  ]);
}

function oneCalendarMonth() {
  const d=new Date(); const day=d.getUTCDate();
  d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth()+1);
  const last=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();
  d.setUTCDate(Math.min(day,last));
  return d.toISOString().replace('T',' ').replace(/\.\d{3}Z$/,'');
}

// One atomic, conditional batch: cap, duplicate, existing paid plan and expiry checks
// cannot race another redemption. A Silver reference code cannot be stacked/reused.
export async function redeemCommercialPromo(env,user,promo) {
  if(!user.emailVerified) return err('Verify your email before redeeming a reference code',403);
  const id=newId();
  const endsAt=promo.planCode==='silver' && Number(promo.durationDays)===30 ? oneCalendarMonth() : dateAfterDays(promo.durationDays);
  if(!endsAt) return err('Invalid access duration');
  const condition=`EXISTS (SELECT 1 FROM commercial_promo_redemptions WHERE id=?)`;
  const results=await env.DB.batch([
    env.DB.prepare(`INSERT INTO commercial_promo_redemptions (id,promo_id,employer_id,previous_plan_code,access_ends_at)
      SELECT ?,p.id,a.employer_id,'free',? FROM commercial_promo_codes p JOIN employer_commercial_accounts a ON a.employer_id=?
      WHERE p.id=? AND p.active=1 AND (p.expires_at IS NULL OR datetime(p.expires_at)>datetime('now'))
      AND (p.max_redemptions IS NULL OR p.redemption_count<p.max_redemptions) AND a.plan_code='free'
      AND NOT EXISTS (SELECT 1 FROM billing_subscriptions b WHERE b.employer_id=a.employer_id AND b.status IN ('active','trialing','past_due','unpaid','incomplete','paused','unverified'))
      AND NOT EXISTS (SELECT 1 FROM commercial_promo_redemptions r JOIN commercial_promo_codes used ON used.id=r.promo_id
        WHERE r.employer_id=a.employer_id AND (r.promo_id=p.id OR (p.plan_code='silver' AND used.plan_code='silver')))`).bind(id,endsAt,user.id,promo.id),
    env.DB.prepare(`UPDATE commercial_promo_codes SET redemption_count=redemption_count+1 WHERE id=? AND ${condition}`).bind(promo.id,id),
    env.DB.prepare(`UPDATE employer_commercial_accounts SET plan_code=?,status='trial',source='promo',started_at=CURRENT_TIMESTAMP,access_ends_at=?,updated_at=CURRENT_TIMESTAMP WHERE employer_id=? AND ${condition}`).bind(promo.planCode,endsAt,user.id,id),
    env.DB.prepare(`INSERT INTO commercial_history (id,employer_id,event_type,plan_code,description,actor_user_id) SELECT ?,?,'plan_assigned',?, ?,? WHERE ${condition}`).bind(newId(),user.id,promo.planCode,`Reference code ${promo.code} applied until ${endsAt} UTC.`,user.id,id)
  ]);
  if(!results[0]?.meta?.changes) return err('Code unavailable, already used, or your account has an existing plan or subscription.',409);
  return json({ok:true,type:'promo',planCode:promo.planCode,accessEndsAt:endsAt});
}

function stripeEnd(seconds){return new Date(seconds*1000).toISOString().replace('T',' ').replace(/\.\d{3}Z$/,'');}
async function validPaidSubscription(env,employerId){
  return env.DB.prepare(`SELECT b.*,p.sort_order AS plan_rank FROM billing_subscriptions b JOIN commercial_plans p ON p.code=b.plan_code
    WHERE b.employer_id=? AND b.status IN ('active','trialing') AND b.current_period_end>unixepoch('now')
    ORDER BY b.updated_at DESC,b.stripe_subscription_id DESC LIMIT 1`).bind(employerId).first();
}
export async function applyPlan(env, employerId, planCode, {
  status = "active",
  durationDays = null,
  accessEndsAt = null,
  source = "admin",
  actorUserId = null,
  description = null
} = {}) {
  const plan = await env.DB.prepare(
    `SELECT code, name, sort_order AS planRank, featured_job_limit AS featuredJobLimit
     FROM commercial_plans WHERE code=?`
  ).bind(planCode).first();
  if (!plan) throw new Error("Plan not found");

  await ensureCommercialAccount(env, employerId,{refresh:false});
  let endsAt = accessEndsAt || (durationDays ? dateAfterDays(durationDays) : null);
  let restorePaid=false;
  if(source==='admin' || source==='upgrade_request'){
    const paid=await validPaidSubscription(env,employerId);
    if(paid){
      if(planCode===paid.plan_code){source='stripe';status='active';endsAt=stripeEnd(paid.current_period_end);restorePaid=true;}
      else {
        if(planCode==='free' || Number(plan.planRank)<=Number(paid.plan_rank)) throw new Error('Select the paid plan to remove the upgrade, or a higher plan. Billing changes must be made in Stripe.');
        source='admin_subscription';
      }
    }else if(planCode!=='free'){
      const pending=await env.DB.prepare(`SELECT 1 FROM billing_subscriptions WHERE employer_id=? AND status NOT IN ('canceled','incomplete_expired') LIMIT 1`).bind(employerId).first();
      if(pending) throw new Error('Restore or cancel the unpaid subscription before assigning a paid plan.');
    }
  }
  // Stripe billing records are always refreshed, but a live admin upgrade wins.
  // The SQL guard also protects against a webhook racing an admin assignment.
  const update=await env.DB.prepare(`UPDATE employer_commercial_accounts
    SET plan_code=?,status=?,source=?,started_at=CURRENT_TIMESTAMP,access_ends_at=?,updated_at=CURRENT_TIMESTAMP
    WHERE employer_id=? AND (?<> 'stripe' OR ?=1 OR NOT (
      source='admin_subscription' AND status IN ('active','trial') AND (access_ends_at IS NULL OR datetime(access_ends_at)>datetime('now'))
      AND EXISTS(SELECT 1 FROM billing_subscriptions b WHERE b.employer_id=employer_commercial_accounts.employer_id AND b.status IN ('active','trialing') AND b.current_period_end>unixepoch('now'))
      AND (SELECT sort_order FROM commercial_plans WHERE code=employer_commercial_accounts.plan_code) > ?
    ))`).bind(planCode,status,source,endsAt,employerId,source,restorePaid?1:0,plan.planRank).run();
  if(!update.meta?.changes) return {plan,accessEndsAt:endsAt,preservedUpgrade:true};
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO commercial_history
       (id, employer_id, event_type, plan_code, description, actor_user_id)
       VALUES (?, ?, 'plan_assigned', ?, ?, ?)`
    ).bind(
      newId(), employerId, planCode,
      description || `${plan.name} plan assigned${endsAt ? ` until ${endsAt}` : ""}.`,
      actorUserId
    )
  ]);

  await enforcePlanLimits(env, employerId, planCode);
  if(planCode==='free') await env.DB.prepare("DELETE FROM job_promotions WHERE employer_id=? AND EXISTS (SELECT 1 FROM employer_commercial_accounts WHERE employer_id=? AND plan_code='free')").bind(employerId,employerId).run();
  // Promotions purchased through plan allowances expire with access; on a
  // successful renewal extend only existing promotions on active listings.
  if((source==='stripe' || source==='admin_subscription') && planCode!=='free') {
    await env.DB.prepare(`UPDATE job_promotions SET ends_at=? WHERE employer_id=? AND source='plan' AND job_id IN (SELECT id FROM jobs WHERE status='active') AND EXISTS (SELECT 1 FROM employer_commercial_accounts WHERE employer_id=? AND source=? AND plan_code=?)`).bind(endsAt,employerId,employerId,source,planCode).run();
  }

  return { plan, accessEndsAt: endsAt };
}

export async function getCommercialSnapshot(env, employerId) {
  await ensureCommercialAccount(env, employerId);

  const account = await env.DB.prepare(
    `SELECT a.employer_id AS employerId, a.plan_code AS planCode,
            a.status, a.source, a.started_at AS startedAt,
            a.access_ends_at AS accessEndsAt, a.updated_at AS updatedAt,
            p.name AS planName, p.description AS planDescription,
            p.price_mode AS priceMode, p.monthly_price_cents AS monthlyPriceCents,
            p.active_job_limit AS activeJobLimit,
            p.featured_job_limit AS featuredJobLimit,
            p.is_public AS isPublic
     FROM employer_commercial_accounts a
     JOIN commercial_plans p ON p.code=a.plan_code
     WHERE a.employer_id=?`
  ).bind(employerId).first();

  const usage = await env.DB.prepare(
    `SELECT
       (SELECT COUNT(*) FROM jobs WHERE employer_id=? AND status='active') AS activeJobs,
       (SELECT COUNT(*)
        FROM job_promotions jp
        JOIN jobs j ON j.id=jp.job_id
        WHERE jp.employer_id=? AND j.status='active'
          AND (jp.ends_at IS NULL OR datetime(jp.ends_at) > datetime('now'))) AS featuredJobs`
  ).bind(employerId, employerId).first();

  const { results: plans } = await env.DB.prepare(
    `SELECT code, name, description, price_mode AS priceMode,
            monthly_price_cents AS monthlyPriceCents,
            active_job_limit AS activeJobLimit,
            featured_job_limit AS featuredJobLimit,
            is_public AS isPublic, sort_order AS sortOrder
     FROM commercial_plans
     WHERE is_public=1 OR code=?
     ORDER BY sort_order, name`
  ).bind(account.planCode).all();

  const { results: requests } = await env.DB.prepare(
    `SELECT r.id, r.requested_plan_code AS requestedPlanCode,
            p.name AS requestedPlanName, r.message, r.status,
            r.admin_note AS adminNote, r.created_at AS createdAt,
            r.reviewed_at AS reviewedAt
     FROM commercial_plan_requests r
     JOIN commercial_plans p ON p.code=r.requested_plan_code
     WHERE r.employer_id=?
     ORDER BY r.created_at DESC LIMIT 20`
  ).bind(employerId).all();

  const { results: history } = await env.DB.prepare(
    `SELECT event_type AS eventType, plan_code AS planCode,
            description, created_at AS createdAt
     FROM commercial_history
     WHERE employer_id=?
     ORDER BY created_at DESC LIMIT 30`
  ).bind(employerId).all();

  const referral = await env.DB.prepare(
    `SELECT rc.code,
            (SELECT COUNT(*) FROM employer_referrals er
             WHERE er.referrer_employer_id=rc.employer_id) AS referralCount
     FROM employer_referral_codes rc
     WHERE rc.employer_id=?`
  ).bind(employerId).first();

  return {
    account,
    usage: {
      activeJobs: Number(usage?.activeJobs || 0),
      featuredJobs: Number(usage?.featuredJobs || 0)
    },
    plans: plans || [],
    requests: requests || [],
    history: history || [],
    referralCode: referral?.code || null,
    referralCount: Number(referral?.referralCount || 0)
  };
}

// Counts live published jobs by placement type; -1 is the unlimited sentinel.
export async function checkJobSlot(env, employerId, { promoted=false, excludeJobId=null } = {}) {
  const snap=await getCommercialSnapshot(env, employerId);
  const totalCap=Number(snap.account.activeJobLimit);
  const promotedCap=Number(snap.account.featuredJobLimit);
  // Every active listing consumes one total job slot, including promoted listings.
  const standardCap=totalCap;
  const counts=await env.DB.prepare(`SELECT
    COUNT(*) AS total,
    COALESCE(SUM(CASE WHEN jp.job_id IS NOT NULL THEN 1 ELSE 0 END),0) AS promoted
    FROM jobs j LEFT JOIN job_promotions jp ON jp.job_id=j.id
      AND (jp.ends_at IS NULL OR datetime(jp.ends_at)>datetime('now'))
    WHERE j.employer_id=? AND j.status='active' AND (? IS NULL OR j.id<>?)`)
    .bind(employerId,excludeJobId,excludeJobId).first();
  const total=Number(counts?.total||0), promotions=Number(counts?.promoted||0);
  const standard=total-promotions;
  // A promoted listing needs BOTH a total job slot and an available promotion.
  // A regular listing needs only a total job slot.
  const allowed=(totalCap<0||total<totalCap)
    && (!promoted||promotedCap<0||promotions<promotedCap);
  return {allowed,total,promotions,standard,totalCap,promotedCap,standardCap,snapshot:snap};
}

export async function canActivateJob(env, employerId, excludeJobId = null, promoted=false) {
  const result=await checkJobSlot(env,employerId,{promoted,excludeJobId});
  return {allowed:result.allowed,count:result.total,limit:result.totalCap,snapshot:result.snapshot};
}

export async function canFeatureJob(env, employerId, jobId = null) {
  const snapshot = await getCommercialSnapshot(env, employerId);
  const limit = Number(snapshot.account.featuredJobLimit || 0);
  const existing = jobId ? await env.DB.prepare(
    `SELECT job_id FROM job_promotions
     WHERE job_id=? AND employer_id=?
       AND (ends_at IS NULL OR datetime(ends_at)>datetime('now'))`
  ).bind(jobId, employerId).first() : null;

  return {
    allowed: limit < 0 || (limit > 0 && (Boolean(existing) || snapshot.usage.featuredJobs < limit)),
    existing: Boolean(existing),
    count: snapshot.usage.featuredJobs,
    limit,
    snapshot
  };
}

export function normalizeCommercialCode(value) {
  return cleanCode(value);
}

export function accessEndFromDays(days) {
  return dateAfterDays(days);
}
