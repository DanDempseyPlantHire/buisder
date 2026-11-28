# Deas Jobs v25.25 — Production Plans and Promoted Jobs

## Changes
- All user-facing “Featured” job badges and text replaced with “Promoted”. The internal database/API column `is_featured` is deliberately unchanged to preserve compatibility.
- New subscriptions: **Free** (1 standard / 0 promoted, €0), **Silver** (1 / 1, €4.99), **Gold** (1 / 2, €12.99), **Platinum** (2 / 3, €24.99), **Diamond** (4 / 5, €44.99), **Ultra** (unlimited / unlimited, €99.99). All paid prices are *per month*.
- Employers see the new tiers under **Plans**, with paid checkout through Stripe *when enabled*.
- Admin can still modify names, prices, total and promoted allowances under **Admin → Plans**. `active_job_limit` counts **standard + promoted**; `featured_job_limit` means promoted slots. `-1` means unlimited for both, and must be set on both Ultra limits.
- Employers can choose **Post as promoted job** when publishing, or promote/unpromote active jobs where allowances permit.
- Server-side limits enforced for job creation, reopening, promotion changes and job imports. Older jobs above a new allowance remain visible but the employer cannot add more until below their limits.
- Pilot registration requirement, sign-up pilot input and main Pilot tabs removed from the live experience. Historical pilot data, old plan records, and historical billing subscriptions retained to avoid data loss.

## Deployment — important order
1. Back up your production Cloudflare D1 database (Workers & Pages → D1 → select your DB). Confirm production binding `DB`.
2. **Before deploying code:** In D1 Console run `migration-plans-v25.25-d1.sql` in the same production database. This is repeatable but resets the *new* tier prices to this release's values if rerun. Don't rerun it after you edit prices in Admin.
3. Extract the update ZIP and copy only the supplied `public` and `functions` files to the same paths in your existing GitHub repository. Do not delete the whole folders and **do not** upload the SQL migration into a public web folder.
4. Commit/push the changes in GitHub Desktop to your production branch, then confirm **Production** deployment on Cloudflare. The patch changes existing Functions and adds none.
5. Reopen the web app, go to **Employer → Plans** to view the six plans; check **Admin → Plans** for correct prices, and publish one normal and one promoted *test listing* under a Silver test account.
6. Billing checkout remains controlled by the v25.23 Stripe setup and existing Admin toggle. Do not enable live checkout until Stripe, VAT, subscription terms, cancellation and guardianship/account-holder requirements are resolved and test mode has passed.

## Billing caution
Existing Stripe Growth/Pro subscriptions are **not automatically migrated or repriced**. Those tiers remain as hidden legacy records. If you have existing paying subscribers, migrate them in Stripe and D1 separately after reviewing their contracts. Do not blindly change existing subscription entitlements.

## Risk and scope
- No existing jobs, applications or historical records intentionally deleted.
- All job types, including work experience, count toward active job slots.
- Production Stripe payments and real-device UI not tested here. Test with separate test employer and jobseeker accounts.
- Concurrent simultaneous requests could, in principle, race the application-level quota check. For larger-scale monetization, database-atomic quota reservation is recommended.
