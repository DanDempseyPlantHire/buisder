# Deas Jobs v25.29 — Standard Stripe Payments for test and live

## Scope
- One updated existing function: `functions/api/billing/[[path]].js` (based on v25.28).
- For Stripe Checkout creation, sends `managed_payments[enabled]=false` for **both** `sk_test_` and `sk_live_` keys. This avoids Managed Payments requiring an eligible product tax code.
- Preserves v25.28 checkout reconciliation, webhooks, diagnostics, subscription plan allowances, and customer portal.
- No database migration or frontend files. No additional Functions files.

## IMPORTANT
This configures **standard Stripe Payments**: Deas Jobs, not Stripe, is the merchant of record. Stripe does not automatically determine/collect/remit applicable VAT under this configuration. Before accepting real payments confirm legal merchant/entity, identity, VAT registration and pricing treatment; obtain qualified Irish tax advice if needed. This patch is a narrow technical fix, NOT a certification that billing lifecycle and tax compliance are production ready.

## Deploy
1. Keep Admin > Plans > Paid checkout **disabled**. If currently enabled for sandbox testing, turn it off first.
2. Back up your repo. Extract this ZIP and overlay `functions/api/billing/[[path]].js` at the matching path; do not delete/replace the rest of the Functions folder.
3. Commit and push with GitHub Desktop. Confirm Cloudflare Pages Production deployment succeeds.
4. Confirm no change to employer plan pricing or job quotas.
5. Before replacing your Stripe sandbox secrets, check the test account's webhook deliveries (`checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`) return HTTP 200 and genuinely update the Deas Jobs plan without using Restore paid subscription. Resolve any webhook failure first.
6. Complete Stripe live-account onboarding and guardian account ownership requirements where relevant. Configure live Stripe billing portal; create live webhook endpoint with SNAPSHOT events and matching `whsec_` signing secret.
7. In Cloudflare, change encrypted `STRIPE_SECRET_KEY` to live `sk_live_...` and `STRIPE_WEBHOOK_SECRET` to the signing secret for the NEW live webhook destination. Redeploy. Do not mix live and sandbox credentials. Never commit secrets to GitHub.
8. Confirm `https://deasjobs.com/api/billing/diagnostics` as Admin shows `environment: live`, Stripe connected, DB OK, live secrets configured; checkout remains disabled until controlled transaction.
9. In a short controlled test window, turn on Admin > Plans > paid checkout, buy Silver with an authorised real card, verify Stripe live subscription, webhook deliveries, Deas Jobs plan and invoice; then test cancellation and renewal behavior and resolve any mismatch before broader launch.
10. Turn checkout off between tests. Disabling checkout prevents new purchases but does NOT cancel existing recurring subscriptions.

## Isolation note
Your historical v25.28 sandbox test employer was linked to a test `cus_` and subscription. Stripe live API keys cannot query sandbox customer/subscription IDs. Use a fresh, separate employer account for live tests. Do not blindly delete production D1 billing records or make changes to real customers' subscriptions.

## Relevant Stripe docs
- https://docs.stripe.com/payments/managed-payments/eligibility
- https://docs.stripe.com/keys
- https://docs.stripe.com/webhooks
- https://docs.stripe.com/billing/subscriptions/webhooks
- https://docs.stripe.com/get-started/account/set-up
