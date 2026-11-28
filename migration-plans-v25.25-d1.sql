-- Deas Jobs v25.25: production subscription tiers (EUR cents). Run after v25.23.
-- Idempotent. Historical subscriptions and employer applications are preserved.
INSERT INTO commercial_plans (code,name,description,price_mode,monthly_price_cents,active_job_limit,featured_job_limit,is_public,sort_order)
VALUES
('silver','Silver','1 standard job + 1 promoted job','fixed',499,2,1,1,20),
('gold','Gold','1 standard job + 2 promoted jobs','fixed',1299,3,2,1,30),
('platinum','Platinum','2 standard jobs + 3 promoted jobs','fixed',2499,5,3,1,40),
('diamond','Diamond','4 standard jobs + 5 promoted jobs','fixed',4499,9,5,1,50),
('ultra','Ultra','Unlimited standard and promoted jobs','fixed',9999,-1,-1,1,60)
ON CONFLICT(code) DO UPDATE SET
 name=excluded.name,description=excluded.description,price_mode=excluded.price_mode,
 monthly_price_cents=excluded.monthly_price_cents,active_job_limit=excluded.active_job_limit,
 featured_job_limit=excluded.featured_job_limit,is_public=1,sort_order=excluded.sort_order,
 updated_at=CURRENT_TIMESTAMP;
UPDATE commercial_plans SET name='Free',description='1 standard job; no promoted jobs',
 price_mode='free',monthly_price_cents=0,active_job_limit=1,featured_job_limit=0,
 is_public=1,sort_order=10,updated_at=CURRENT_TIMESTAMP WHERE code='free';
-- Retain historical tiers for existing employer and Stripe records, but hide from new purchases.
UPDATE commercial_plans SET is_public=0,updated_at=CURRENT_TIMESTAMP WHERE code IN ('pilot','growth','pro');
-- Retire pilot-only access for employers without a paid Stripe subscription.
UPDATE employer_commercial_accounts SET plan_code='free',status='active',source='production_migration',
 access_ends_at=NULL,updated_at=CURRENT_TIMESTAMP
 WHERE plan_code='pilot' AND NOT EXISTS (
 SELECT 1 FROM billing_subscriptions bs WHERE bs.employer_id=employer_commercial_accounts.employer_id
 AND bs.status IN ('active','trialing'));
-- Stop requiring codes for public registrations; keep old pilot data for audit history.
UPDATE pilot_settings SET invite_required=0,feedback_enabled=0,pilot_name='Deas Jobs',updated_at=CURRENT_TIMESTAMP WHERE id='default';
