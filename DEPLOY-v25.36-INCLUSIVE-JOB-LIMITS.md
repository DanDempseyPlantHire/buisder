# Deas Jobs v25.36 — Inclusive Job Slot Allowances (UPDATE ONLY)

## Correct plan allowances (monthly)

| Plan | Total active listings | Max promoted within total | Monthly price |
|---|---:|---:|---:|
| Free | 1 | 0 | €0 |
| Silver | 1 | 1 | €4.99 |
| Gold | 2 | 1 | €12.99 |
| Platinum | 3 | 2 | €24.99 |
| Diamond | 5 | 4 | €44.99 |
| Ultra | Unlimited | Unlimited | €99.99 |

**Important:** Promoted listings COUNT toward total active job slots, not on top of them. A Gold employer can have 2 active jobs, max 1 promoted. Work experience shares the total active limit. Promoting or demoting an existing active job does NOT create another job or consume another total slot.

## Install in order

1. Back up your production Cloudflare D1 database and affected GitHub files.
2. Cloudflare → D1 → select your production DB → Console. Run `migration-v25.36-inclusive-promoted-slots.sql` **once**. It is also safe to run again; it does not change subscription prices.
3. Extract this ZIP; overlay the included `public/` and `functions/` paths in your existing GitHub repository. DO NOT replace the entire folders, or delete unrelated files. These are modified files only.
4. Commit/push via GitHub Desktop; confirm Cloudflare Pages Production deploy succeeds.
5. Refresh app/PWA. Admin → Plans must show updated total/promoted allowances, with original prices unchanged.

## Verify after deployment

- Fresh Free: 1 regular, 0 promoted.
- Fresh Silver: 1 active job total; it may be promoted. A second job must be rejected.
- Fresh Gold: 2 active jobs maximum, with no more than 1 promoted. Changing an existing promoted job back to regular should succeed without requiring an extra slot.
- Fresh Platinum: 3 active jobs maximum; up to 2 promoted.
- Fresh Diamond: 5 active jobs maximum; up to 4 promoted.
- Ultra: no limit on active or promoted.
- Employer → Jobs: 'Job slots left' decreases when any active job is posted; 'Promotions left' decreases only when a job is promoted. Existing regular jobs can be promoted even when all total slots are occupied, if promotion capacity remains.
- Check posting from the app AND the integration API; pause/reopen also respects the plan. Check Admin and Employer Plans display consistent numbers.
- To avoid billing changes, do not edit Stripe products/subscriptions. No Stripe keys or webhook changes are required.

## Existing published jobs above new limits

The migration does NOT delete, pause or unpromote existing jobs. Some Silver, Gold, Platinum or Diamond employers might already have more jobs than their new lower allowance. They may manage their existing jobs, but cannot create or reopen another job until they have space; closing/pausing jobs reduces the active count. Review these accounts separately before selling the corrected plans.

## Files changed

- `migration-v25.36-inclusive-promoted-slots.sql` — updates plan limits and descriptions.
- `functions/_lib/commercial.js` — shared quota check; promoted included in total.
- `functions/api/jobs/index.js` — quota messages.
- `functions/api/jobs/[id].js` — reopening respects total/promotion caps.
- `functions/api/jobs/[id]/feature.js` — removing a promotion never consumes extra total slot.
- `functions/api/integrations/jobs.js` — import quota messaging and check promoted reopening.
- `public/login.html` — employer + admin plan and Jobs usage view.
- `public/i18n.js` — translated labels.
- `public/sw.js` — cache version.

## Validation notes

Static syntax, SQL idempotence, frontend formula assertions and backend quota scenarios were tested locally. Production Cloudflare/D1/Stripe end-to-end testing is still needed. The patch does not change monthly billing prices or any existing Stripe subscription IDs.
