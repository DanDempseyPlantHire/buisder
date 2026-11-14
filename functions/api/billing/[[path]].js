import { err, json, requireUser, requireAdmin, newId } from '../../_lib/db.js';
import { applyPlan, ensureCommercialAccount } from '../../_lib/commercial.js';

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
  if(!r.ok)throw new Error(data?.error?.message||'Payment service unavailable');
  return data;
}
async function settings(env){return await env.DB.prepare('SELECT enabled FROM billing_settings WHERE id=1').first();}
async function currentSubscription(env, employerId){
  return env.DB.prepare(`SELECT stripe_subscription_id AS id, plan_code AS planCode,
    status, cancel_at_period_end AS cancelAtPeriodEnd, current_period_end AS periodEnd
    FROM billing_subscriptions WHERE employer_id=? ORDER BY updated_at DESC LIMIT 1`).bind(employerId).first();
}
async function status(context){
  const {user,error}=await requireUser(context,'employer');if(error)return error;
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
  const {user,error}=await requireUser(context,'employer');if(error)return error;
  if(!user.emailVerified)return err('Verify your email before subscribing',403);
  const cfg=await settings(context.env);
  if(!cfg?.enabled)return err('Online payments are not enabled yet',403);
  if(!context.env.STRIPE_SECRET_KEY || !context.env.STRIPE_WEBHOOK_SECRET)return err('Payments are not configured',503);
  const body=await context.request.json().catch(()=>null);
  const code=text(body?.planCode).toLowerCase();
  if(!/^[a-z0-9_-]{1,40}$/.test(code)||code==='free')return err('Select a paid plan');
  const plan=await context.env.DB.prepare(`SELECT code,name,description,monthly_price_cents AS amount FROM commercial_plans
    WHERE code=? AND price_mode='fixed' AND is_public=1`).bind(code).first();
  if(!plan || !Number.isInteger(plan.amount) || plan.amount<50 || plan.amount>100000000)return err('This paid plan is unavailable');
  await ensureCommercialAccount(context.env,user.id);
  const active=await context.env.DB.prepare(`SELECT stripe_subscription_id FROM billing_subscriptions
    WHERE employer_id=? AND status IN ('active','trialing','past_due','unpaid') LIMIT 1`).bind(user.id).first();
  if(active)return err('You already have a Stripe subscription. Use Manage billing before purchasing another plan.',409);
  const existing=await context.env.DB.prepare('SELECT stripe_customer_id AS id FROM billing_customers WHERE employer_id=?').bind(user.id).first();
  const v={
    'mode':'subscription','success_url':`${ORIGIN}/login.html?billing=success`,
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
  v[existing?.id?'customer':'customer_email']=existing?.id||user.email;
  const session=await stripe(context.env,'/checkout/sessions',v,`deas-${user.id}-${code}-${Math.floor(Date.now()/3600000)}`);
  if(!session.url || !session.url.startsWith('https://checkout.stripe.com/'))return err('Payment provider did not return a checkout page',502);
  return respond({url:session.url});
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
async function syncSubscription(env,sub){
  const customerId=typeof sub.customer==='string'?sub.customer:sub.customer?.id;
  if(!customerId)return;
  let owner=await env.DB.prepare('SELECT employer_id AS employerId FROM billing_customers WHERE stripe_customer_id=?').bind(customerId).first();
  const id=sub.metadata?.employer_id;
  if(!owner && id){
    const exists=await env.DB.prepare("SELECT id FROM users WHERE id=? AND role='employer'").bind(id).first();
    if(exists){await env.DB.prepare('INSERT OR IGNORE INTO billing_customers (employer_id,stripe_customer_id) VALUES (?,?)').bind(id,customerId).run();owner={employerId:id};}
  }
  if(!owner)return;
  const code=sub.metadata?.plan_code;
  const plan=code && await env.DB.prepare('SELECT code FROM commercial_plans WHERE code=?').bind(code).first();
  if(!plan)return;
  const periodEnd=Number.isSafeInteger(sub.current_period_end)?sub.current_period_end:null;
  await env.DB.prepare(`INSERT INTO billing_subscriptions
   (stripe_subscription_id,employer_id,stripe_customer_id,plan_code,status,current_period_end,cancel_at_period_end)
   VALUES (?,?,?,?,?,?,?)
   ON CONFLICT(stripe_subscription_id) DO UPDATE SET status=excluded.status,
   plan_code=excluded.plan_code,current_period_end=excluded.current_period_end,
   cancel_at_period_end=excluded.cancel_at_period_end,updated_at=CURRENT_TIMESTAMP`)
   .bind(sub.id,owner.employerId,customerId,code,sub.status,periodEnd,sub.cancel_at_period_end?1:0).run();
  if(allowedStatuses.has(sub.status)){
    await applyPlan(env,owner.employerId,code,{source:'stripe',status:'active',description:`Stripe subscription ${sub.id}: ${sub.status}`});
  } else {
    const otherActive=await env.DB.prepare(`SELECT stripe_subscription_id FROM billing_subscriptions WHERE employer_id=? AND stripe_subscription_id<>? AND status IN ('active','trialing') LIMIT 1`).bind(owner.employerId,sub.id).first();
    const active=await env.DB.prepare(`SELECT plan_code FROM employer_commercial_accounts WHERE employer_id=? AND source='stripe'`).bind(owner.employerId).first();
    if(active && !otherActive){await applyPlan(env,owner.employerId,'free',{source:'stripe',status:'active',description:`Stripe subscription ${sub.id}: ${sub.status}`});}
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
  const supported=['checkout.session.completed','customer.subscription.created','customer.subscription.updated','customer.subscription.deleted'];
  if(!supported.includes(event.type))return respond({received:true});
  await env.DB.prepare(`INSERT OR IGNORE INTO billing_webhook_events (stripe_event_id,event_type) VALUES (?,?)`).bind(event.id,event.type).run();
  const processed=await env.DB.prepare('SELECT processed FROM billing_webhook_events WHERE stripe_event_id=?').bind(event.id).first();
  if(processed?.processed)return respond({received:true,duplicate:true});
  try{
    if(event.type==='checkout.session.completed'){
      const obj=event.data.object;
      const employerId=obj.client_reference_id||obj.metadata?.employer_id;
      const customerId=typeof obj.customer==='string'?obj.customer:obj.customer?.id;
      const owner=await env.DB.prepare("SELECT id FROM users WHERE id=? AND role='employer'").bind(employerId).first();
      if(owner && customerId){
        await env.DB.prepare('INSERT OR IGNORE INTO billing_customers (employer_id,stripe_customer_id) VALUES (?,?)').bind(employerId,customerId).run();
      }
      if(obj.subscription){
        const sub=await stripe(env,`/subscriptions/${encodeURIComponent(obj.subscription)}`);
        await syncSubscription(env,sub);
      }
    } else {
      // Read current Stripe state to reduce out-of-order event downgrade risks.
      const object=event.data.object;
      const sub=event.type==='customer.subscription.deleted'?object:await stripe(env,`/subscriptions/${encodeURIComponent(object.id)}`);
      await syncSubscription(env,sub);
    }
    await env.DB.prepare('UPDATE billing_webhook_events SET processed=1 WHERE stripe_event_id=?').bind(event.id).run();
    return respond({received:true});
  }catch(e){return err('Webhook processing failed',500);}
}
function path(context){const p=context.params?.path;return Array.isArray(p)?p.join('/'):text(p);}
export async function onRequestGet(context){
  if(path(context)==='status')return status(context);
  if(path(context)==='admin')return adminStatus(context);
  return err('Not found',404);
}
export async function onRequestPost(context){
  const p=path(context);
  if(p==='webhook')return webhook(context);
  if(p==='checkout')return checkout(context);
  if(p==='portal')return portal(context);
  if(p==='admin')return adminSave(context);
  return err('Not found',404);
}
