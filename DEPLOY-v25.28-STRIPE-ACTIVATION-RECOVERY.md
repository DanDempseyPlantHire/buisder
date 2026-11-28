# Deas Jobs v25.28 — Stripe subscription activation / recovery

## Why this patch exists
A customer completed Stripe Checkout but their Deas Jobs employer plan still showed Free. The previous Checkout success URL did not provide the Checkout Session ID, and the frontend did not immediately refresh the employer's plan. Missing or failing webhooks could leave a paid subscription unlinked.

## Files to replace (update only)
- `functions/api/billing/[[path]].js`
- `public/login.html`
- `public/sw.js`

No new Functions routes or database migrations. Subscription prices and quotas unchanged.

## Deploy
1. Extract the ZIP and overlay its `public/` and `functions/` contents into your current GitHub repo. Do not delete the existing directories.
2. Commit and push with GitHub Desktop to production.
3. Verify the Cloudflare Pages **Production** deployment succeeds.
4. Open the **same test employer account** that completed payment. Go to **Plans**, then select **Restore paid subscription**.
5. The app searches Stripe for an active subscription with that exact Deas Jobs employer ID in Stripe's subscription metadata, securely synchronizes the subscription record, then refreshes the account and plan.
6. If it says `No active subscription found`, do NOT buy again. Inspect Stripe **Test/Sandbox → Billing → Subscriptions** for an active test subscription and check **Developers → Event destinations / Webhooks → deliveries** for `customer.subscription.created`, `customer.subscription.updated`, and `checkout.session.completed` to the exact endpoint `https://deasjobs.com/api/billing/webhook`.
7. On future purchases, the return URL includes Stripe's `{CHECKOUT_SESSION_ID}`. The app confirms the session by fetching it directly from Stripe, verifying the session and subscription belong to the signed-in employer, then refreshes the plan automatically. The webhook remains essential for ongoing renewals/cancellations.

## Safety
- Never try another purchase when an active Stripe subscription may already exist.
- Both restoration and post-checkout confirmation are read-only against Stripe; they do not create or alter payments or subscriptions there.
- The backend checks the user session and employer role, Stripe subscription status, Stripe metadata employer ID/plan, and Stripe customer linkage. It rejects multiple active subscriptions instead of choosing one.
- A successful page redirect by itself does **not** activate the plan. The server verifies Stripe's authoritative subscription record.
- The Stripe Search API is eventually consistent, so very recent purchases might not appear immediately; future success URL confirmations use direct retrieval instead.
- Do not use a `sk_live_` key for test subscriptions. Test and live accounts are separate.
- If webhooks are failing, fix their delivery even after the plan is restored, or future cancellations/renewals may not update the app.
