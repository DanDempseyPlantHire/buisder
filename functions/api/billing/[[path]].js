import { err, json, requireUser, requireAdmin, newId } from '../../_lib/db.js';
import { applyPlan, ensureCommercialAccount, refreshExpiredCommercialAccess, stripeAccessState } from '../../_lib/commercial.js';
import {activateUrgentBoost} from '../../_lib/urgent-boost.js';

// Stripe REST directly from Cloudflare Workers. No SDK and no card details on our servers.
const STRIPE_API = 'https://api.stripe.com/v1';
const ORIGIN = 'https://deasjobs.com';
const allowedStatuses = new Set(['active','trialing']);
const text = v => String(v ?? '');
const respond = (data, status=200) => json(data, {status,headers:{'Cache-Control':'no-store'}});

async function stripe(env, path, values=null, idempotencyKey=null) {
  if (!env.STRIPE_SECRET_KEY) throw new Error('Stripe account not connected');
  const options={method: values===null?'GET':'POST',headers:{'Authorization':`Bearer ${env.STRIPE_SECRET_KEY}`}};
  if(values!==null){options.headers['Content-Type']='application/x-www-form-urlencoded';options.body=new URLSearchParams(values);}
  if(idempotencyKey)options.headers['Idempotency-Key']=idempotencyKey;
  const r=await fetch(STRIPE_API+path,options);
  const data=await r.json().catch(()=>({}));
  if(!r.ok){
    // Preserve Stripe's HTTP status and error code for secure server-side diagnostics.
    // Do not return secret keys, customer identifiers, or raw Stripe payloads to browsers.
    const e=new Error(String(data?.error?.message||'Stripe request failed').slice(0,400));
    e.stripeStatus=r.status;
    e.stripeCode=String(data?.error?.code||data?.error?.type||'unknown').slice(0,80);
    e.stripeParam=String(data?.error?.param||'').slice(0,80);
    e.stripeRequestId=r.headers.get('request-id')||null;
    throw e;
  }
  return data;
}
function checkoutFailure(e,stage){
  const reference=crypto.randomUUID().slice(0,12);
  // Log detail only to Cloudflare Functions logs. Never print credential values.
  const message=String(e?.message||'Unknown error')
    .replace(/(?:sk|pk)_(?:live|test)_[a-zA-Z0-9]+|whsec_[a-zA-Z0-9]+/g,'[redacted]')
    .slice(0,400);
  console.error('Deas Jobs billing checkout failure',JSON.stringify({
    reference,stage,errorName:String(e?.name||'Error'),message,
    stripeStatus:e?.stripeStatus||null,stripeCode:e?.stripeCode||null,
    stripeParam:e?.stripeParam||null,stripeRequestId:e?.stripeRequestId||null
  }));
  if(stage==='stripe_checkout'){
    const status=Number(e?.stripeStatus||0);
    const reason=status===401?'Stripe rejected the API key. Check your Stripe secret key in Cloudflare.'
      :status===403?'Stripe declined this account request. Review account access and verification in Stripe.'
      :status===429?'Stripe is temporarily rate-limiting payments. Try again later.'
      :status===400?'Stripe rejected the checkout configuration. Check your Stripe API request logs.'
      :'Stripe checkout could not be created. Check your Stripe API logs.';
    return respond({error:`${reason} Reference: ${reference}`,code:'stripe_checkout_failed',reference},502);
  }
  return respond({
    error:`Checkout could not start because of a server or database configuration error. Check Cloudflare Functions logs. Reference: ${reference}`,
    code:'billing_server_error',reference
  },503);
}
async function settings(env){return await env.DB.prepare('SELECT enabled FROM billing_settings WHERE id=1').first();}
async function currentSubscription(env, employerId){
  return env.DB.prepare(`SELECT stripe_subscription_id AS id, plan_code AS planCode,
    status, cancel_at_period_end AS cancelAtPeriodEnd, current_period_end AS periodEnd
    FROM billing_subscriptions WHERE employer_id=? ORDER BY updated_at DESC LIMIT 1`).bind(employerId).first();
}
async function status(context){
  const {user,error}=await requireUser(context,'employer');if(error)return error;
  if(context.env.STRIPE_SECRET_KEY){
    try{
      const existing=await currentSubscription(context.env,user.id);
      if(existing?.id) await syncSubscription(context.env,await readSubscription(context.env,existing.id));
    }catch(e){console.warn('Stripe status refresh failed',String(e?.stripeCode||e?.name||'error'));}
  }
  await refreshExpiredCommercialAccess(context.env,user.id);
  const [cfg,sub,customer]=await Promise.all([
    settings(context.env),currentSubscription(context.env,user.id),
    context.env.DB.prepare('SELECT stripe_customer_id AS id FROM billing_customers WHERE employer_id=?').bind(user.id).first()
  ]);
  return respond({enabled:!!cfg?.enabled,configured:!!context.env.STRIPE_SECRET_KEY,subscription:sub,canManage:!!customer?.id});
}
async function adminStatus(context){
  const {error}=await requireAdmin(context);if(error)return error;
  const cfg=await settings(context.env);
  return respond({enabled:!!cfg?.enabled,hasSecret:!!context.env.STRIPE_SECRET_KEY,hasWebhookSecret:!!context.env.STRIPE_WEBHOOK_SECRET});
}
async function adminSave(context){
  const {user,error}=await requireAdmin(context);if(error)return error;
  const body=await context.request.json().catch(()=>null);
  if(typeof body?.enabled!=='boolean')return err('Enabled must be true or false');
  if(body.enabled && (!context.env.STRIPE_SECRET_KEY || !context.env.STRIPE_WEBHOOK_SECRET))return err('Stripe secrets must be configured before enabling billing');
  await context.env.DB.prepare('UPDATE billing_settings SET enabled=?, updated_at=CURRENT_TIMESTAMP WHERE id=1').bind(body.enabled?1:0).run();
  await context.env.DB.prepare(`INSERT INTO admin_audit_log (id,admin_user_id,action,target_type,target_id,details)
    VALUES (?,?,'billing_toggle','billing','stripe',?)`).bind(newId(),user.id,JSON.stringify({enabled:body.enabled})).run();
  return respond({ok:true,enabled:body.enabled});
}
async function checkout(context){
  let stage='authentication';
  try{
    const {user,error}=await requireUser(context,'employer');if(error)return error;
    if(!user.emailVerified)return err('Verify your email before subscribing',403);
    stage='billing_settings';
    const cfg=await settings(context.env);
    if(!cfg?.enabled)return err('Online payments are not enabled yet',403);
    if(!context.env.STRIPE_SECRET_KEY || !context.env.STRIPE_WEBHOOK_SECRET)return err('Payments are not configured',503);
    const body=await context.request.json().catch(()=>null);
    const code=text(body?.planCode).toLowerCase();
    if(!/^[a-z0-9_-]{1,40}$/.test(code)||code==='free')return err('Select a paid plan');
    stage='plan_lookup';
    const plan=await context.env.DB.prepare(`SELECT code,name,description,monthly_price_cents AS amount FROM commercial_plans
      WHERE code=? AND price_mode='fixed' AND is_public=1`).bind(code).first();
    if(!plan || !Number.isInteger(plan.amount) || plan.amount<50 || plan.amount>100000000)return err('This paid plan is unavailable');
    stage='commercial_account';
    await ensureCommercialAccount(context.env,user.id);
    stage='existing_subscription';
    const active=await context.env.DB.prepare(`SELECT stripe_subscription_id FROM billing_subscriptions
      WHERE employer_id=? AND status IN ('active','trialing','past_due','unpaid','incomplete','paused','unverified') LIMIT 1`).bind(user.id).first();
    if(active)return err('You already have a Stripe subscription. Use Manage billing before purchasing another plan.',409);
    stage='billing_customer';
    const existing=await context.env.DB.prepare('SELECT stripe_customer_id AS id FROM billing_customers WHERE employer_id=?').bind(user.id).first();
    const v={
      'mode':'subscription','success_url':`${ORIGIN}/login.html?billing=success&session_id={CHECKOUT_SESSION_ID}`,
      'cancel_url':`${ORIGIN}/login.html?billing=cancelled`,
      'client_reference_id':user.id,
      'line_items[0][price_data][currency]':'eur',
      'line_items[0][price_data][unit_amount]':String(plan.amount),
      'line_items[0][price_data][recurring][interval]':'month',
      'line_items[0][price_data][product_data][name]':`Deas Jobs — ${plan.name}`,
      'line_items[0][quantity]':'1',
      'metadata[employer_id]':user.id,
      'metadata[plan_code]':plan.code,
      'subscription_data[metadata][employer_id]':user.id,
      'subscription_data[metadata][plan_code]':plan.code,
      'billing_address_collection':'auto',
      'allow_promotion_codes':'false'
    };
    // Deas Jobs uses standard Stripe Payments (the business is the merchant of record),
    // in both sandbox and live mode. Managed Payments requires separate product tax-code
    // classification/eligibility and must not be enabled without explicit review.
    // This setting does NOT calculate or collect VAT: tax compliance remains the
    // business's responsibility and needs to be resolved before accepting live payments.
    v['managed_payments[enabled]']='false';
    v[existing?.id?'customer':'customer_email']=existing?.id||user.email;
    stage='stripe_checkout';
    // A previous failed Stripe response may be cached under an idempotency key.
    // Use a fresh key for each deliberate checkout attempt; the active-subscription
    // check above still prevents creating a second paid subscription.
    const session=await stripe(context.env,'/checkout/sessions',v,`deas-checkout-${crypto.randomUUID()}`);
    if(!session.url || !session.url.startsWith('https://checkout.stripe.com/'))return err('Payment provider did not return a checkout page',502);
    return respond({url:session.url});
  }catch(e){return checkoutFailure(e,stage);}
}

// v25.28: Reconcile an existing payment. This endpoint NEVER creates a charge.
// A verified Stripe Checkout Session is the strong immediate source; for an
// earlier purchase without a return session ID, search the Stripe subscription
// metadata created by our checkout request. Stripe search is eventually consistent.
async function reconcile(context){
  const {user,error}=await requireUser(context,'employer');if(error)return error;
  if(!context.env.STRIPE_SECRET_KEY)return err('Stripe is not configured',503);
  const body=await context.request.json().catch(()=>({}));
  const sessionId=text(body?.sessionId).trim();
  const env=context.env;
  let eligible=[];
  try{
    if(sessionId){
      if(!/^cs_(?:test_|live_)[A-Za-z0-9_]{5,180}$/.test(sessionId))return err('Invalid Stripe Checkout Session ID',400);
      const session=await stripe(env,`/checkout/sessions/${encodeURIComponent(sessionId)}`);
      if(session.mode!=='subscription' || session.status!=='complete')return err('This checkout has not completed',409);
      if(session.client_reference_id!==user.id || session.metadata?.employer_id!==user.id)return err('This checkout belongs to another account',403);
      const subId=typeof session.subscription==='string'?session.subscription:session.subscription?.id;
      if(!subId)return err('Stripe has not created a subscription for this checkout yet',409);
      const sub=await stripe(env,`/subscriptions/${encodeURIComponent(subId)}`);
      const sessionCustomer=typeof session.customer==='string'?session.customer:session.customer?.id;
      const subCustomer=typeof sub.customer==='string'?sub.customer:sub.customer?.id;
      if(!sessionCustomer || sessionCustomer!==subCustomer)return err('Stripe customer mismatch',409);
      eligible=[sub];
    }else{
      // For an older completed checkout, the original return URL lacked session_id.
      // Search only this user's subscription metadata, never by email alone.
      const query=`metadata['employer_id']:'${user.id.replace(/[^A-Za-z0-9_-]/g,'')}'`;
      const search=await stripe(env,`/subscriptions/search?query=${encodeURIComponent(query)}&limit=30`);
      eligible=Array.isArray(search.data)?search.data:[];
    }
    const matching=eligible.filter(sub=>
      sub && sub.object==='subscription' &&
      sub.metadata?.employer_id===user.id &&
      typeof sub.metadata?.plan_code==='string' &&
      allowedStatuses.has(sub.status) &&
      typeof sub.id==='string' &&
      (typeof sub.customer==='string'||typeof sub.customer?.id==='string'));
    if(matching.length===0)return err('No active subscription found yet. Check the Stripe test subscription and webhook deliveries; do not purchase again.',404);
    // Never choose between multiple paid subscriptions silently: duplicate billing risk.
    if(matching.length>1)return err('Multiple active Stripe subscriptions exist. Review duplicate subscriptions in Stripe before restoring access.',409);
    const sub=await readSubscription(env,matching[0].id);
    const customerId=typeof sub.customer==='string'?sub.customer:sub.customer.id;
    // Refuse to map an existing Stripe customer to a different employer.
    const mapped=await env.DB.prepare('SELECT employer_id AS employerId FROM billing_customers WHERE stripe_customer_id=?').bind(customerId).first();
    if(mapped && mapped.employerId!==user.id)return err('Stripe customer belongs to a different account',403);
    const prior=await env.DB.prepare('SELECT stripe_customer_id AS id FROM billing_customers WHERE employer_id=?').bind(user.id).first();
    if(prior?.id && prior.id!==customerId){
      const other=await env.DB.prepare(`SELECT stripe_subscription_id FROM billing_subscriptions
        WHERE employer_id=? AND stripe_customer_id<>? AND status IN ('active','trialing') LIMIT 1`).bind(user.id,customerId).first();
      if(other)return err('Another Stripe subscription is already linked to this employer. Contact support before proceeding.',409);
      await env.DB.prepare('UPDATE billing_customers SET stripe_customer_id=? WHERE employer_id=?').bind(customerId,user.id).run();
    }
    // syncSubscription verifies that plan_code exists and that access is active.
    await syncSubscription(env,sub);
    const account=await env.DB.prepare('SELECT plan_code AS planCode, source FROM employer_commercial_accounts WHERE employer_id=?').bind(user.id).first();
    const verified=await env.DB.prepare(`SELECT 1 FROM billing_subscriptions WHERE stripe_subscription_id=? AND employer_id=? AND status IN ('active','trialing') AND current_period_end>unixepoch('now')`).bind(sub.id,user.id).first();
    if(!verified || !(account?.source==='admin_subscription' || (account?.source==='stripe' && account.planCode===sub.metadata.plan_code))){
      return err('Stripe subscription was found, but Deas Jobs could not activate the plan. Check Cloudflare billing logs.',503);
    }
    return respond({ok:true,planCode:account.planCode,status:sub.status});
  }catch(e){
    const ref=crypto.randomUUID().slice(0,12);
    console.error('Deas Jobs billing reconciliation failed',JSON.stringify({reference:ref,
      stripeStatus:e?.stripeStatus||null,stripeCode:e?.stripeCode||null,
      message:String(e?.message||'Unknown').replace(/(?:sk|pk)_(?:live|test)_[a-zA-Z0-9]+|whsec_[a-zA-Z0-9]+/g,'[redacted]').slice(0,280)}));
    return respond({error:`Could not verify the Stripe subscription. Check Cloudflare billing logs. Reference: ${ref}`,reference:ref},503);
  }
}
async function portal(context){
  const {user,error}=await requireUser(context,'employer');if(error)return error;
  const cust=await context.env.DB.prepare('SELECT stripe_customer_id AS id FROM billing_customers WHERE employer_id=?').bind(user.id).first();
  if(!cust)return err('No subscription billing account found',404);
  const session=await stripe(context.env,'/billing_portal/sessions',{customer:cust.id,return_url:`${ORIGIN}/login.html`});
  if(!session.url || !session.url.startsWith('https://billing.stripe.com/'))return err('Billing portal is unavailable',502);
  return respond({url:session.url});
}
function bytesToHex(buf){return Array.from(new Uint8Array(buf)).map(n=>n.toString(16).padStart(2,'0')).join('');}
function equalsHex(a,b){if(a.length!==b.length)return false;let result=0;for(let i=0;i<a.length;i++)result|=a.charCodeAt(i)^b.charCodeAt(i);return result===0;}
async function verifyEvent(raw,header,secret){
  const fields=Object.fromEntries(header.split(',').map(s=>s.trim().split('=')));
  const timestamp=Number(fields.t);
  if(!Number.isSafeInteger(timestamp)||Math.abs(Date.now()/1000-timestamp)>300)return false;
  const sigs=header.split(',').map(s=>s.trim()).filter(s=>s.startsWith('v1=')).map(s=>s.slice(3));
  if(!sigs.length)return false;
  const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const digest=bytesToHex(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(`${timestamp}.${raw}`)));
  return sigs.some(s=>equalsHex(s,digest));
}
function subscriptionIdFromInvoice(invoice){
  const sub=invoice.subscription || invoice.parent?.subscription_details?.subscription;
  return typeof sub==='string'?sub:sub?.id;
}
async function readSubscription(env,id){
  return stripe(env,`/subscriptions/${encodeURIComponent(id)}?expand%5B%5D=latest_invoice`);
}
async function syncSubscription(env,sub){
  const customerId=typeof sub.customer==='string'?sub.customer:sub.customer?.id;
  if(!customerId)return;
  let owner=await env.DB.prepare('SELECT employer_id AS employerId FROM billing_customers WHERE stripe_customer_id=?').bind(customerId).first();
  const id=sub.metadata?.employer_id;
  if(owner && id && owner.employerId!==id) throw new Error('Stripe subscription owner mismatch');
  if(!owner && id){
    const exists=await env.DB.prepare("SELECT id FROM users WHERE id=? AND role='employer'").bind(id).first();
    if(exists){
      await env.DB.prepare('INSERT OR IGNORE INTO billing_customers (employer_id,stripe_customer_id) VALUES (?,?)').bind(id,customerId).run();
      owner=await env.DB.prepare('SELECT employer_id AS employerId FROM billing_customers WHERE stripe_customer_id=?').bind(customerId).first();
      if(owner?.employerId!==id) throw new Error('Stripe customer mapping conflict');
    }
  }
  if(!owner)return;
  const code=sub.metadata?.plan_code;
  const plan=code && await env.DB.prepare('SELECT code FROM commercial_plans WHERE code=?').bind(code).first();
  if(!plan)return;
  const prior=await env.DB.prepare('SELECT status,current_period_end FROM billing_subscriptions WHERE stripe_subscription_id=?').bind(sub.id).first();
  if(sub.status==='active' && typeof sub.latest_invoice==='string')sub={...sub,latest_invoice:await stripe(env,`/invoices/${encodeURIComponent(sub.latest_invoice)}`)};
  const {status,periodEnd}=stripeAccessState(sub,prior);
  await env.DB.prepare(`INSERT INTO billing_subscriptions
   (stripe_subscription_id,employer_id,stripe_customer_id,plan_code,status,current_period_end,cancel_at_period_end)
   VALUES (?,?,?,?,?,?,?)
   ON CONFLICT(stripe_subscription_id) DO UPDATE SET status=excluded.status,
   plan_code=excluded.plan_code,current_period_end=excluded.current_period_end,
   cancel_at_period_end=excluded.cancel_at_period_end,updated_at=CURRENT_TIMESTAMP`)
   .bind(sub.id,owner.employerId,customerId,code,status,periodEnd,sub.cancel_at_period_end?1:0).run();
  if(allowedStatuses.has(status)){
    const endsAt=new Date(periodEnd*1000).toISOString().replace('T',' ').replace(/\.\d{3}Z$/,'');
    const current=await env.DB.prepare(`SELECT plan_code AS planCode,source,access_ends_at AS endsAt FROM employer_commercial_accounts WHERE employer_id=?`).bind(owner.employerId).first();
    if(current?.source!=='stripe'||current.planCode!==code||current.endsAt!==endsAt){
      await applyPlan(env,owner.employerId,code,{source:'stripe',status:'active',accessEndsAt:endsAt,description:`Stripe subscription ${sub.id}: ${status}`});
    }
  } else {
    // Revoke only the subscription entitlement, never unrelated manual/promo access.
    // A different valid subscription may still cover the same plan.
    await refreshExpiredCommercialAccess(env,owner.employerId);
  }
}
async function webhook(context){
  const {request,env}=context;
  if(!env.STRIPE_WEBHOOK_SECRET)return err('Webhook not configured',503);
  const raw=await request.text();
  if(raw.length>1500000)return err('Event too large',413);
  if(!(await verifyEvent(raw,request.headers.get('stripe-signature')||'',env.STRIPE_WEBHOOK_SECRET)))return err('Invalid Stripe signature',400);
  let event;try{event=JSON.parse(raw);}catch{return err('Malformed event',400);}
  if(typeof event?.id!=='string'||!/^evt_[\w]+$/.test(event.id))return err('Invalid event',400);
  const supported=['checkout.session.completed','customer.subscription.created','customer.subscription.updated','customer.subscription.deleted','customer.subscription.paused','customer.subscription.resumed','invoice.payment_failed','invoice.paid','invoice.payment_action_required','invoice.marked_uncollectible'];
  if(!supported.includes(event.type))return respond({received:true});
  await env.DB.prepare(`INSERT OR IGNORE INTO billing_webhook_events (stripe_event_id,event_type) VALUES (?,?)`).bind(event.id,event.type).run();
  const processed=await env.DB.prepare('SELECT processed FROM billing_webhook_events WHERE stripe_event_id=?').bind(event.id).first();
  if(processed?.processed)return respond({received:true,duplicate:true});
  try{
    if(event.type==='checkout.session.completed'){
      const obj=event.data.object;
      if(obj.mode==='payment' && obj.metadata?.deas_product==='urgent_boost'){
        const applied=await activateUrgentBoost(env,obj);
        if(!applied)console.warn('Urgent Boost payment requires manual review',obj.id);
        await env.DB.prepare('UPDATE billing_webhook_events SET processed=1 WHERE stripe_event_id=?').bind(event.id).run();
        return respond({received:true,boostApplied:applied});
      }
      if(obj.mode!=='subscription')return respond({received:true});
      const employerId=obj.client_reference_id||obj.metadata?.employer_id;
      const customerId=typeof obj.customer==='string'?obj.customer:obj.customer?.id;
      const owner=await env.DB.prepare("SELECT id FROM users WHERE id=? AND role='employer'").bind(employerId).first();
      if(owner && customerId){
        await env.DB.prepare('INSERT OR IGNORE INTO billing_customers (employer_id,stripe_customer_id) VALUES (?,?)').bind(employerId,customerId).run();
      }
      if(obj.subscription){
        const sub=await readSubscription(env,typeof obj.subscription==='string'?obj.subscription:obj.subscription.id);
        await syncSubscription(env,sub);
      }
    } else {
      // Read current Stripe state to reduce out-of-order event downgrade risks.
      const object=event.data.object;
      const subId=event.type.startsWith('invoice.')?subscriptionIdFromInvoice(object):object.id;
      if(subId){
        const sub=event.type==='customer.subscription.deleted'?object:await readSubscription(env,subId);
        await syncSubscription(env,sub);
      }
    }
    await env.DB.prepare('UPDATE billing_webhook_events SET processed=1 WHERE stripe_event_id=?').bind(event.id).run();
    return respond({received:true});
  }catch(e){console.error('Deas Jobs billing webhook failure',JSON.stringify({type:event.type,code:e?.stripeCode||null,message:String(e?.message||'Processing error').slice(0,240)}));return err('Webhook processing failed',500);}
}
async function diagnostics(context){
  const {error}=await requireAdmin(context);if(error)return error;
  const env=context.env;
  const needed=['billing_settings','billing_customers','billing_subscriptions',
    'billing_webhook_events','commercial_plans','employer_commercial_accounts'];
  const result={
    secretConfigured:!!env.STRIPE_SECRET_KEY,
    webhookSecretConfigured:!!env.STRIPE_WEBHOOK_SECRET,
    environment:text(env.STRIPE_SECRET_KEY).startsWith('sk_test_')?'test':
      text(env.STRIPE_SECRET_KEY).startsWith('sk_live_')?'live':'unknown',
    database:{ok:false,missingTables:[]},
    checkoutEnabled:false,
    silverPlanAvailable:false,
    stripe:{connected:false,code:null,httpStatus:null}
  };
  try{
    const rows=await env.DB.prepare(`SELECT name FROM sqlite_master
      WHERE type='table' AND name IN ('billing_settings','billing_customers',
      'billing_subscriptions','billing_webhook_events','commercial_plans',
      'employer_commercial_accounts')`).all();
    const found=new Set((rows.results||[]).map(r=>r.name));
    result.database.missingTables=needed.filter(n=>!found.has(n));
    result.database.ok=result.database.missingTables.length===0;
    if(result.database.ok){
      const config=await settings(env);
      result.checkoutEnabled=!!config?.enabled;
      const plan=await env.DB.prepare(`SELECT code FROM commercial_plans
        WHERE code='silver' AND price_mode='fixed' AND is_public=1
          AND monthly_price_cents>0 LIMIT 1`).first();
      result.silverPlanAvailable=!!plan;
    }
  }catch(e){
    console.error('Billing diagnostics database check failed',String(e?.message||e).slice(0,300));
    result.database.error='Database check failed; view Cloudflare Functions logs';
  }
  if(result.secretConfigured){
    try{
      // Read-only Stripe account check; no charges, subscriptions or customer changes.
      await stripe(env,'/account');
      result.stripe.connected=true;
    }catch(e){
      result.stripe.code=e?.stripeCode||'connection_failed';
      result.stripe.httpStatus=e?.stripeStatus||null;
      console.error('Billing diagnostics Stripe check failed',JSON.stringify({
        code:result.stripe.code,status:result.stripe.httpStatus,
        requestId:e?.stripeRequestId||null
      }));
    }
  }
  return respond(result);
}
function path(context){const p=context.params?.path;return Array.isArray(p)?p.join('/'):text(p);}
export async function onRequestGet(context){
  if(path(context)==='status')return status(context);
  if(path(context)==='admin')return adminStatus(context);
  if(path(context)==='diagnostics')return diagnostics(context);
  return err('Not found',404);
}
export async function onRequestPost(context){
  const p=path(context);
  if(p==='webhook')return webhook(context);
  if(p==='checkout')return checkout(context);
  if(p==='portal')return portal(context);
  if(p==='reconcile')return reconcile(context);
  if(p==='admin')return adminSave(context);
  return err('Not found',404);
}
