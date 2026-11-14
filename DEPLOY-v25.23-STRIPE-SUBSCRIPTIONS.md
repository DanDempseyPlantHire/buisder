# Deas Jobs v25.23 — Stripe subscription billing (update-only release)

## Scope
- **Employer-only** monthly subscriptions, through Stripe Checkout (hosted payment page).
- Stripe Customer Portal for payment-method changes, invoice history, and subscription cancellation.
- The **Admin > Plans** page supports editing plan prices (€ per month), name, description, capacity, and whether a plan is public.
- **Admin > Plans > Stripe subscription payments** can explicitly enable or disable new paid checkouts.
- **Employer > Settings > Billing & subscriptions** and an employer dashboard shortcut open the plan selection page.
- Signed-in jobseekers are not charged.
- No card data is handled or stored in Deas Jobs.
- Payment methods (cards, Apple Pay, Google Pay, etc.) depend on what Stripe enables for your account/region/customer.

## IMPORTANT: Safe rollout order
**1. Make sure v25.22 and all prior patches are deployed.** This update is incremental and contains only changed files.

**2. Apply the D1 migration FIRST** to your Production D1 database. In Cloudflare Dashboard > Storage & databases > D1 > select the database bound as `DB` to your Pages project > Console, run `migration-billing-v25.23-d1.sql`. Run it against Preview D1 as well if testing in Preview. The script is repeatable.

**3. Copy this ZIP's `public` and `functions` paths into your existing GitHub repo** and replace matching files. **Do not delete** either directory or re-upload the whole app. Commit and push with GitHub Desktop. The added billing Function keeps total Functions under 100.

**4. Create a Stripe account** (test mode first) and verify that the account is legally allowed to receive payments. Under-18 owners need an adult representative/legal guardian per Stripe rules. Do not use another person's identity without their involvement.

**5. In Cloudflare Pages > your project > Settings > Variables and Secrets**, set the following **encrypted secrets** for Production (and separate Stripe test values for Preview if testing):
- `STRIPE_SECRET_KEY` (`sk_test_...` for testing, `sk_live_...` only after approval)
- `STRIPE_WEBHOOK_SECRET` (`whsec_...` for the webhook below)
Never put keys in JavaScript, your GitHub repo, public files, or chat. Redeploy after saving secrets if required by Cloudflare.

**6. Stripe Dashboard > Developers > Webhooks / Event destinations:**
- Endpoint URL: `https://deasjobs.com/api/billing/webhook`
- Event types: `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`.
- Paste that endpoint's signing secret into `STRIPE_WEBHOOK_SECRET`.
- Configure **Stripe Customer Portal** (allow cancellation, update payment methods, and invoices as appropriate) in the Stripe Dashboard.

**7. Set prices while payments are OFF.** Admin > Plans > Edit plan. For Growth and Pro, select **Monthly subscription**, enter the EUR price, and save. `Free` should remain free. `Pilot` may remain non-public. Existing Stripe customers are NOT automatically repriced when you edit a plan amount.

**8. Test fully with Stripe test mode** and two separate accounts: one admin and one employer.
- Confirm the price is correct in Checkout and no card fields appear on your domain.
- Pay with a Stripe test card (Stripe documents test card numbers).
- Check webhook delivery and the employer's paid plan / job limit.
- Check the Customer Portal: payment method management, invoices, and cancellation.
- Verify cancelled subscriptions return to Free when Stripe reports cancellation (at period end when applicable).
- Verify that trying to delete an active paid employer account is safely rejected.
- Ensure a failed checkout does not upgrade the employer.

**9. Before going live, update Terms of Use, privacy disclosures, business identity, billing/cancellation/refund policy, invoices, tax/VAT treatment and any Irish/EU consumer/business obligations with qualified advisers.** Do not enable real charges without that review. Stripe Tax is NOT configured automatically by this patch.

**10. Enable live billing:** switch to LIVE Stripe keys and webhook secret, redeploy, then Admin > Plans > Stripe subscription payments > tick **Enable paid checkout** > Save. This is an explicit opt-in. Disabling checkout later stops NEW checkout sessions, **not charges on existing subscriptions**. Existing subscriptions must be cancelled in Stripe or through the customer's Stripe Portal.

## Important operational notes
- Hosted Stripe checkout is always launched from `https://deasjobs.com` and returns to `/login.html`.
- The `enabled` flag starts **OFF**, even if an earlier migration or initial database had pricing columns.
- Editing EUR amounts updates *new* checkouts only; existing subscriptions keep their original price. To move subscribers to a new amount, manage the migration/proration and required notice in Stripe.
- Current Free and manually assigned plans are preserved unless a Stripe subscription transition changes the plan.
- The app stores Stripe customer/subscription identifiers and billing status; it **never** stores card numbers, CVVs, or banking credentials.
- Stripe sends webhook events to the public endpoint, which verifies its HMAC signature before changing plan access. Page redirects alone never grant access.
- Account deletion is blocked while the employer has an active/unpaid Stripe subscription; cancel it first and wait for the end of the billing period or contact support.
- Do NOT delete the billing database tables while live subscriptions exist.
- Admin-configurable price amounts must be reviewed for correct VAT disclosures before being published.

## Files in patch
- `public/login.html` — admin prices, billing UI, employer Settings shortcut
- `public/sw.js` — cache version
- `functions/api/billing/[[path]].js` — Checkout, Portal, Stripe webhooks and admin billing switch
- `functions/api/admin/commercial/[[path]].js` — price validation
- `functions/api/account/[[path]].js` — safe employer deletion
- `functions/api/admin/users/[userId].js` — safe admin deletion
- `migration-billing-v25.23-d1.sql` — D1 tables (apply manually)

## Deployment verification
This release has undergone local syntax checks and SQLite migration checks. **Stripe integration cannot be live-tested without your account, secrets and live deployment.** Do not mistake successful Cloudflare deployment for a validated payment system.
