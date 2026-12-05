# Deas Jobs v25.37 — Youth access and matching (UPDATE-ONLY)

## What changed
- Removed the employer **Experience** required/helpful selection on create and edit forms.
- Removed the jobseeker **Experience** filter and the 10-point experience factor in frontend and backend match scores. Scoring now normalises the remaining factors to 100.
- Removed employers' **16+/18+** age selector; the platform is for **applicants 16 and older** and no higher employer-selected job minimum is enforced. Existing 18+ flags are reset by the migration.
- Removed age and experience restrictions from job cards, job details, employer listings and public job pages.
- Updated normal posting, editing and authorised API job imports so old clients cannot reintroduce 18+ or required-experience flags.
- Kept the optional work/volunteering description in jobseeker profiles; it is **not** a condition of eligibility or a match scoring factor.
- Added employer-facing reminders that roles and working hours must be lawful for 16–17-year-olds.
- No changes to subscriptions, billing, job allowances, applications or youth privacy protections.

## Deploy (production)
1. Back up the Production D1 database in Cloudflare.
2. In D1 → Production database → Console, execute **migration-v25.37-youth-access.sql**. This changes existing job `min_age` to `16` and `experience` to `None`, without deleting listings.
3. Extract the ZIP and overlay only included `public/` and `functions/` paths into the existing GitHub repository. Do not remove any other files.
4. Commit and push with GitHub Desktop. Confirm a successful Cloudflare Pages Production deployment.
5. Close/reopen the installed app (or hard-refresh website) to receive the new Service Worker version.

## Test after deployment
- Employer → Jobs → Post: no Experience or age selector; notice for 16–17 workers displayed.
- Employer → Jobs → Edit: no Experience or age selector.
- Jobseeker → Jobs/Work Experience → Filters: no experience filter.
- Sign in as a 16–17-year-old test account: an existing job previously marked 18+ is visible and can be applied for, unless blocked for a separate reason such as already applied/skipped or job closed.
- Public /jobs/<job-id>: no historical experience/age restrictions.
- Confirm jobs, promoted placements, application status, payment plans and photo safety still work.
- Inspect any **free-text descriptions** that manually state "18+" or "experience required"; this patch does **not** rewrite employer-authored descriptions.

## Important legal boundary
The platform age threshold does not make every role legally suitable for a 16- or 17-year-old. In Ireland, young workers have restrictions on hours, night work and hazardous tasks. Employers must list only suitable opportunities and verify eligibility before hiring. References: Workplace Relations Commission, Employment of Children and Young Persons: https://www.workplacerelations.ie/en/what_you_should_know/employer-obligations/employment_of_children_and_young_persons/ .

## Changed files
- public/login.html
- public/i18n.js
- public/sw.js
- functions/_lib/matching.js
- functions/api/jobs/index.js
- functions/api/jobs/[id].js
- functions/api/integrations/jobs.js
- functions/jobs/[id].js
- migration-v25.37-youth-access.sql
- this deployment guide

No additional Cloudflare Functions files were created.
