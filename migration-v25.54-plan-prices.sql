-- Deas Jobs V25.54: new subscription catalogue prices, in EUR cents.
-- Run on the D1 database bound to the deployment, after v25.38.
-- Existing Stripe subscriptions, benefits, promo codes and limits are untouched.
-- Repeatable; no schema changes. Does not change the Free tier or urgent boosts.
UPDATE commercial_plans
SET monthly_price_cents = CASE code
    WHEN 'silver'   THEN 1999
    WHEN 'gold'     THEN 3499
    WHEN 'platinum' THEN 5999
    WHEN 'diamond'  THEN 8999
    WHEN 'ultra'    THEN 11999
  END,
  updated_at = CURRENT_TIMESTAMP
WHERE code IN ('silver','gold','platinum','diamond','ultra')
  AND price_mode = 'fixed'
  AND monthly_price_cents IS NOT CASE code
    WHEN 'silver'   THEN 1999
    WHEN 'gold'     THEN 3499
    WHEN 'platinum' THEN 5999
    WHEN 'diamond'  THEN 8999
    WHEN 'ultra'    THEN 11999
  END;
