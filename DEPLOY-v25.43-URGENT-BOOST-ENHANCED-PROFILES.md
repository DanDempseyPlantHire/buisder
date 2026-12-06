# Deas Jobs v25.43 — Urgent Boost and enhanced employer profiles

## Scope
This update is based on v25.42. It does NOT implement a paid jobseeker applicant-ranking subscription because Irish employment-agency fee rules require a legal review; applications remain free and are not reordered by payment.

1. Employer Urgent Hiring Boost: €29.99 one-time for 7 days, for an existing active job. It appears before normal promoted and standard jobs in eligible swipe feeds and verified public job listings. It does not create an additional job slot and does not guarantee applicants.
2. Enhanced employer profiles for Gold, Platinum, Diamond, Ultra: employer introduction and workplace-benefits text; displayed on job details and verified public employer/job pages, hidden outside eligible plans. Existing logo and business description remain.
3. Additional Stripe Checkout webhook processing and authenticated reconciliation. Payments do not activate boosts merely because a browser is redirected back to Deas Jobs.

## Deployment instructions
1. **Back up the Cloudflare D1 production database before changes.**
2. In Cloudflare D1 → Production Database → Console run `migration-v25.43-urgent-boost-enhanced-profiles.sql` **ONCE ONLY**. This creates `urgent_boost_orders` and `job_urgent_boosts` and adds two columns to `employer_profiles`. SQLite `ALTER TABLE` will report duplicate-column errors if rerun. No existing records are removed.
3. Copy the `functions` and `public` folders from this patch into the existing GitHub repository, preserving relative paths and overwriting matching files. The new function is `functions/api/urgent-boost/[[path]].js`; preserve its double square brackets.
4. Commit and push, then check successful Cloudflare Production deployment. The existing Stripe secrets (`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`) remain unchanged.
5. Ensure your Stripe webhook event destination includes `checkout.session.completed` (already used by subscriptions). No new event destination is needed. The existing signed webhook route handles the one-time boost.
6. In test mode, use a dedicated employer with an active job and open Employer → Jobs → **Urgent Boost (€29.99 / 7 days)**. Complete Stripe Checkout using the official test card `4242 4242 4242 4242`. Test your webhook deliveries and verify the job moves above promoted and standard listings in the feed and public listings (public listings require verified employers).
7. Refresh Employer → Jobs. Confirm the label shows an active boost and an end date. Opening the job's details should show 'Urgent hire'. Confirm automatic expiry behaviour using controlled test database timestamps, not production edits.
8. Confirm Gold, Platinum, Diamond and Ultra employers can edit the enhanced employer introduction and benefits under Employer → Business. Confirm that Free and Silver cannot modify or publish enhanced fields.
9. Inspect Terms and pricing/checkout amounts and confirm applicable VAT arrangements before opening the feature to paying customers. The €29.99 charge is a one-off Stripe payment, NOT recurring; existing monthly plans are unchanged.

## Important constraints
- The normal active-job and promoted-job slot limits are unchanged.
- Urgent boosts only affect priority among eligible listings; jobs still respect age, category, location, availability and the separate work-experience feed.
- If a job is paused or closed after a boost starts, the seven-day window continues; no automatic extension. If a job closes before payment confirmation, the order is flagged for manual review/refund and not activated.
- If Checkout returns but the app does not show the boost, choose **Restore urgent boost purchase** on Employer → Jobs; this checks Stripe's payment status and job ownership and never charges again.
- If Checkout is abandoned, the same job cannot open another checkout for 30 minutes. This prevents accidental duplicate purchases; users can resume or retry after expiry.
- Stripe products do not need to be created manually; the integration passes the one-time price at Checkout.
- A successful simulated test is NOT confirmation that the live Stripe integration has passed end-to-end testing.
- Business enhanced profiles add employer introduction and workplace benefits; this release does not add a workplace photo gallery.
