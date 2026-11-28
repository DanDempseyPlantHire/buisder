# Deas Jobs v25.27 — Stripe Managed Payments checkout fix (TEST MODE)

## Why checkout failed
Cloudflare's Stripe error says: `Invalid line_items[0]: the product tax code is missing.` Stripe Managed Payments is enabled by default on the connected account. The application creates an inline product without a tax code, which Managed Payments rejects.

## What this patch changes
- For Stripe **test** keys (`sk_test_`), it explicitly requests **standard Stripe Checkout** with `managed_payments[enabled]=false`. Stripe supports this parameter. No product tax code is required for Managed Payments when the mode is disabled.
- It **does not change live checkout** or silently select a tax classification. A live tax/Merchant-of-Record decision must be made before billing customers.
- Keeps the v25.26 diagnostic endpoint, webhook signature verification, subscription logic, and plan prices intact.

## Deploy (update-only)
1. Extract the ZIP.
2. Replace your existing `functions/api/billing/[[path]].js` with the included file, preserving the exact folder path. **Do not remove the other Functions files.**
3. Commit and push in GitHub Desktop to the production branch.
4. Check Cloudflare Pages **Production** deployment succeeds.
5. Sign into Deas Jobs as a test employer and open **Plans > Silver > Subscribe** using Stripe's sandbox (`sk_test_`) credentials.
6. Confirm Stripe Checkout opens and that the amount is €4.99/month. Use Stripe's documented test card `4242 4242 4242 4242`, any future expiry and any 3-digit CVC. Verify `checkout.session.completed` and subscription webhook deliveries, then check the Silver job allowances.

## Important warnings
- With `managed_payments[enabled]=false`, Stripe is a payment processor, **not** the merchant of record for those sandbox checkouts. Deas Jobs would be responsible for tax treatment under standard Stripe Payments if this configuration were used live.
- The patch deliberately affects sandbox checkouts only. Do **not** assume live payments are ready to launch because the test works.
- For live billing decide either (A) standard Stripe Payments with Deas Jobs' own VAT/tax obligations, or (B) Stripe Managed Payments **if eligible**, using a verified eligible product tax code for online job-listing subscriptions. Stripe documents the required `line_items[0][price_data][product_data][tax_code]` field and product eligibility rules.
- Do not use the test Stripe secret key for real transactions and do not send the key in chat or commit it to GitHub.
- No D1 migrations, front-end edits, or new Functions files needed.

## Official Stripe references
- https://docs.stripe.com/payments/managed-payments/set-up
- https://docs.stripe.com/payments/managed-payments/eligibility
- https://docs.stripe.com/api/checkout/sessions/create
