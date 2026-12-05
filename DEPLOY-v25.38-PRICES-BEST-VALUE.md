# Deas Jobs v25.38 — Revised Prices and Ultra Best Value

## Changes

- Gold: €9.99/month; 2 total active job slots, of which 1 may be promoted.
- Platinum: €19.99/month; 3 total active job slots, of which 2 may be promoted.
- Diamond: €39.99/month; 5 total active job slots, of which 4 may be promoted.
- Ultra: €49.99/month; unlimited active and promoted jobs; **Best Value** badge.
- Free remains €0/month (1 total, 0 promoted); Silver remains €4.99/month (1 total, 1 promoted).
- A promoted job occupies one total active-job slot.
- All six tiers retain their previous allowance and status settings.
- Adds localized Best Value badge text in Irish and Spanish. Badge appears on employer plan comparison, Ultra current-plan heading, and admin plan list.

## Deployment — Cloudflare D1 FIRST

1. Back up the Production D1 database.
2. In Cloudflare → D1 → select your Production database → Console, run `migration-v25.38-revised-prices.sql`.
3. Query `SELECT code,name,monthly_price_cents,active_job_limit,featured_job_limit FROM commercial_plans WHERE code IN ('free','silver','gold','platinum','diamond','ultra') ORDER BY sort_order;`. Confirm amounts 0,499,999,1999,3999,4999 and unchanged caps.
4. Copy the `public/` folder from this ZIP over the matching files in your GitHub repo. Do **not** replace the full folder or upload the SQL file to public web hosting.
5. Commit and push using GitHub Desktop. Check the Cloudflare Production deployment succeeded.
6. Refresh Deas Jobs / PWA, then open Employer → Plans and Admin → Plans. Confirm Ultra badge and prices.
7. On a dedicated test employer in Stripe Sandbox, confirm Checkout shows Gold €9.99, Platinum €19.99, Diamond €39.99 and Ultra €49.99 per month. Do not create real duplicate subscriptions.

## Stripe implications

Deas Jobs creates the Stripe recurring price from the selected database amount using `line_items[0][price_data][unit_amount]` at checkout. No Stripe catalogue update is needed for **new** subscriptions. Existing subscriptions **do not** change price automatically; any migration requires deciding effective dates, communicating to customers, and carefully updating Stripe subscription items (including proration policy). Do not cancel/recreate subscriptions solely to apply these prices.

No change to the Stripe keys, webhooks, billing endpoints, database schema, user account data, job quotas, or existing Stripe subscriptions.

**Important:** Do not rerun an older `migration-plans-v25.25-d1.sql` after this migration: that old file can overwrite the updated prices. If you did, rerun v25.38.
