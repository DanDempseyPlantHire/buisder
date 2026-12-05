-- Deas Jobs v25.38 — revised monthly prices (EUR cents).
-- Run AFTER the v25.25 and v25.36 migrations.
-- Updates the prices for NEW subscriptions only. Existing Stripe subscriptions
-- continue at their current Stripe prices unless individually migrated.
-- Preserves plan names, promotion/job caps, existing accounts and subscribers.
-- Safe to run more than once; uses no DELETE and no INSERT.

UPDATE commercial_plans
SET monthly_price_cents=999, updated_at=CURRENT_TIMESTAMP
WHERE code='gold' AND monthly_price_cents<>999;

UPDATE commercial_plans
SET monthly_price_cents=1999, updated_at=CURRENT_TIMESTAMP
WHERE code='platinum' AND monthly_price_cents<>1999;

UPDATE commercial_plans
SET monthly_price_cents=3999, updated_at=CURRENT_TIMESTAMP
WHERE code='diamond' AND monthly_price_cents<>3999;

UPDATE commercial_plans
SET monthly_price_cents=4999, updated_at=CURRENT_TIMESTAMP
WHERE code='ultra' AND monthly_price_cents<>4999;
