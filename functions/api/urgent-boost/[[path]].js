import {json,err,requireUser} from '../../_lib/db.js';
import {activateUrgentBoost} from '../../_lib/urgent-boost.js';
const ORIGIN='https://deasjobs.com';
const stripeApi='https://api.stripe.com/v1';
function respond(x,status=200){return json(x,{status,headers:{'Cache-Control':'no-store'}})}
function path(context){const p=context.params?.path;return Array.isArray(p)?p.join('/'):String(p||'')}
async function stripe(env,path,body){
  const r=await fetch(stripeApi+path,{method:body?'POST':'GET',headers:{Authorization:`Bearer ${env.STRIPE_SECRET_KEY}`,...body?{'Content-Type':'application/x-www-form-urlencoded'}:{}},body:body?new URLSearchParams(body):undefined});
  const data=await r.json().catch(()=>({}));if(!r.ok)throw new Error(`Stripe ${r.status}: ${String(data.error?.code||'request_failed')}`);
  return data;
}
export async function onRequestGet(context){
  const {user,error}=await requireUser(context,'employer');if(error)return error;
  const rows=await context.env.DB.prepare(`SELECT b.job_id AS jobId,b.ends_at AS endsAt
    FROM job_urgent_boosts b JOIN jobs j ON j.id=b.job_id
    WHERE b.employer_id=? AND j.status='active' AND datetime(b.ends_at)>datetime('now')`)
    .bind(user.id).all();
  return respond({boosts:rows.results||[]});
}
export async function onRequestPost(context){
  const {user,error}=await requireUser(context,'employer');if(error)return error;
  if(!user.emailVerified)return err('Verify your employer email first',403);
  const {env}=context;const p=path(context);
  const body=await context.request.json().catch(()=>null);if(!body)return err('Invalid request body');
  if(p==='checkout'){
    const cfg=await env.DB.prepare('SELECT enabled FROM billing_settings WHERE id=1').first();
    if(!cfg?.enabled || !env.STRIPE_SECRET_KEY || !env.STRIPE_WEBHOOK_SECRET)return err('Paid checkout is not enabled',403);
    const jobId=String(body.jobId||'');if(!/^[A-Za-z0-9_-]{1,120}$/.test(jobId))return err('Invalid job',400);
    const job=await env.DB.prepare(`SELECT id,title FROM jobs WHERE id=? AND employer_id=? AND status='active'`).bind(jobId,user.id).first();
    if(!job)return err('Choose one of your active jobs',404);
    const active=await env.DB.prepare(`SELECT job_id FROM job_urgent_boosts WHERE job_id=? AND datetime(ends_at)>datetime('now')`).bind(jobId).first();
    if(active)return err('This job already has an active Urgent Boost',409);
    const pending=await env.DB.prepare(`SELECT stripe_session_id FROM urgent_boost_orders
      WHERE job_id=? AND employer_id=? AND status='pending' AND datetime(created_at)>datetime('now','-30 minutes') LIMIT 1`).bind(jobId,user.id).first();
    if(pending)return err('An Urgent Boost checkout is already pending for this job. Finish or cancel it first; pending checkouts expire after 30 minutes.',409);
    const form={
      mode:'payment',customer_email:user.email,client_reference_id:user.id,
      'payment_method_types[0]':'card',
      success_url:`${ORIGIN}/login.html?urgent_boost=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url:`${ORIGIN}/login.html?urgent_boost=cancelled`,
      'line_items[0][price_data][currency]':'eur',
      'line_items[0][price_data][unit_amount]':'2999',
      'line_items[0][price_data][product_data][name]':'Deas Jobs — Urgent Hiring Boost (7 days)',
      'line_items[0][quantity]':'1',
      'metadata[deas_product]':'urgent_boost',
      'metadata[employer_id]':user.id,
      'metadata[job_id]':jobId,
      'managed_payments[enabled]':'false'
    };
    try{
      const s=await stripe(env,'/checkout/sessions',form);
      if(!s.id||!s.url?.startsWith('https://checkout.stripe.com/'))throw Error('Missing Stripe Checkout Session');
      await env.DB.prepare(`INSERT INTO urgent_boost_orders(stripe_session_id,employer_id,job_id) VALUES (?,?,?)`).bind(s.id,user.id,jobId).run();
      return respond({url:s.url});
    }catch(e){console.error('Urgent Boost checkout failed',String(e.message).slice(0,200));return err('Unable to start Urgent Boost checkout. Review Cloudflare logs.',502);}
  }
  if(p==='reconcile'){
    const sid=String(body.sessionId||'');
    if(!/^cs_(?:test_|live_)[A-Za-z0-9_]{5,180}$/.test(sid))return err('Invalid session',400);
    const order=await env.DB.prepare(`SELECT job_id AS jobId,status FROM urgent_boost_orders WHERE stripe_session_id=? AND employer_id=?`).bind(sid,user.id).first();
    if(!order)return err('Session not found for this employer',404);
    if(order.status==='paid')return respond({ok:true,jobId:order.jobId});
    try{
      const session=await stripe(env,`/checkout/sessions/${encodeURIComponent(sid)}`);
      if(session.client_reference_id!==user.id || session.metadata?.job_id!==order.jobId || session.metadata?.deas_product!=='urgent_boost')return err('Session does not belong to this purchase',403);
      if(session.payment_status!=='paid')return err('Payment has not completed',409);
      const ok=await activateUrgentBoost(env,session);
      return ok?respond({ok:true,jobId:order.jobId}):err('Payment received, but the job cannot be boosted. Contact support for review.',409);
    }catch(e){console.error('Urgent Boost reconcile failed',String(e.message).slice(0,200));return err('Could not verify your payment; check Stripe and try Restore Boost',503);}
  }
  return err('Not found',404);
}
