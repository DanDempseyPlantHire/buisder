# Deas Jobs v25.26 — Stripe Checkout 500 Diagnostics & Handling

## Scope
This update is a **single-file** patch. No database migration or changes to front-end/UI.

Changed file: `functions/api/billing/[[path]].js`

## What was corrected
- Catch checkout creation errors and return a clear error with a **reference code** instead of the generic Cloudflare 500.
- Log a diagnostic event containing only failure stage, Stripe status/code and a reference (no API keys or card data).
- Use a new idempotency key per intentional checkout attempt, avoiding Stripe repeating a failed result cached under the previous fixed hourly key.
- Add an **admin-only** diagnostic URL: `https://deasjobs.com/api/billing/diagnostics`. It checks presence of billing database tables and whether the secret key can authenticate with Stripe. It does **not** make a payment or expose the keys.

## Deployment
1. Extract the ZIP and copy the **one** changed file into the same path in your existing GitHub repo. Do not delete the `functions` folder.
2. Commit and push with GitHub Desktop to your production branch.
3. Confirm a successful Production deployment on Cloudflare.
4. Log in to Deas Jobs as an admin, then visit `https://deasjobs.com/api/billing/diagnostics` in the same browser.
5. Confirm `database.ok`, `secretConfigured`, `webhookSecretConfigured`, `stripe.connected`, `checkoutEnabled` and `silverPlanAvailable` are all true. `environment` should be `test` while testing.
6. If one is false, correct that configuration first.
7. In **Cloudflare → Workers & Pages → Deas Jobs → Deployments → latest Production → View details → Functions → Real-time logs**, start logging. Attempt Silver checkout once from a **test employer**.
8. Find the log entry **Deas Jobs billing checkout failure**, and match its `reference` to the one shown to the employer. `stage` and `stripeCode` identify where it failed. Do not share API keys, webhook signing secrets, or full payment details.

## Safety
- Do not use real credit cards in Stripe test mode.
- Do not enable live checkout until test payments, activation and cancellation work.
- Only admins can call the diagnostic endpoint. It never returns full secret values.
- Checkout error logs omit customer IDs and secret values.
- This patch improves debugging but **cannot guarantee** a successful checkout without correct production D1 tables, Stripe account state and Cloudflare secrets.
- `environment: live` means a live key is configured; do not make test purchases with a real card.
