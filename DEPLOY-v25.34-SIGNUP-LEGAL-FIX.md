# Deas Jobs v25.34 — Signup & Legal Placeholder Fix (UPDATE ONLY)

## What changed
- Signup account-type buttons (Job seeker / Employer) use a clear blue selected state and neutral unselected state, with corrected contrast on the light signup page and accessible selection status.
- Jobseekers now enter **First name** and **Last name** separately. Both are required before signup and combined into the existing `users.name` display-name field; no database change is needed.
- Employer registration retains a single **Business name** input, unchanged in meaning.
- Added Irish and Spanish UI translations for **Last name**.
- Removed visible `[Legal business name required]`, `[Business address required]`, and `[If applicable]` placeholders from Terms and Privacy.
- Legal pages identify Deas Jobs as an Irish partnership trading under the Deas Jobs name and publish the established support/privacy email.
- Verified legal operator identity, business address and CRO business-name registration number still display dynamically when genuinely configured, without displaying missing-field placeholders.
- Removed internal-to-do wording on VAT and international-transfer details from customer-facing documents. This **does not** replace legal/tax review.
- Bumped PWA service-worker cache to ensure updated files load.

## Install
1. Extract the ZIP and overlay its `public/` files into the matching paths in the existing GitHub repository. Do **not** delete or replace whole directories.
2. Commit and push through GitHub Desktop.
3. Confirm a successful Cloudflare Pages **Production** deployment.
4. Open `https://deasjobs.com/login.html?signup=1` in a fresh browser session; verify both account-type buttons and sign-up fields.
5. Test Job seeker with first and last names; confirm the resulting name displays correctly. Test Employer and confirm Business name remains.
6. Check `https://deasjobs.com/terms.html` and `https://deasjobs.com/privacy.html` and verify no bracketed placeholders appear. Refresh the installed PWA if previous content is cached.

## Important legal follow-up
The business's actual legal controller/partner identity, correspondence address and CRO business-name registration number have **not** been supplied in the source files. This update hides missing values instead of inventing them. For a fully transparent legal/privacy notice, configure the correct verified details through the existing legal-public configuration or provide them for a follow-up legal metadata update. Hiding fields is not a substitute for meeting GDPR Article 13 and business-identification disclosure requirements. There is also no confirmation of the correct VAT treatment of the Stripe subscription prices.

## Technical notes
- Updated files only: `public/login.html`, `public/i18n.js`, `public/terms.html`, `public/privacy.html`, `public/sw.js`.
- No D1 migrations, no Stripe code or credentials changes, no Functions changes, no job-limit changes, no logos or icons replaced.
- Signup UI submits a combined `name` string, keeping the existing account API and schema intact.
- Existing users and subscriptions are unaffected.
- Browser screenshot preview was unavailable in this run; tests cover JavaScript syntax, simulated signup requests (jobseeker/employer), legal-data display rules, HTML structure and ZIP integrity. Check actual responsive layout after deployment.
