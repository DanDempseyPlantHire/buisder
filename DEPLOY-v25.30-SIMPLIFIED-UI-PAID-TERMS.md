# Deas Jobs v25.30 — Calm UI + paid subscription terms

## Scope
This is an UPDATE-ONLY patch. Copy only the listed `public/` and `functions/` paths over the existing GitHub repository. Do not delete the existing repository or its Functions folder. No D1 migration is required.

## Changes
- Removes employer Plan page Access History, access/referral code box, and referral-code panel.
- Removes visible signup referral-code field; existing server-side campaign attribution and data are preserved.
- Removes the Admin Plans recent-access-history panel but does not delete database audit records.
- Neutral navy/slate palette with a single restrained blue accent; dark and light themes retained; no logo changes.
- Replaces brown Analytics labels/cards with readable neutral text and simplifies some copy.
- Updates Terms of Service & Use, Privacy Notice, Young Users, Cookies and Data Rights to describe Stripe payments and subscriptions; adds direct Billing Terms link on the employer Plans screen.
- Increments legal versions in functions/_lib/policy.js, so users may be asked to review the updated terms/privacy notice.
- Bumps the service worker cache name.

## Install
1. Ensure **v25.29** is already deployed. Keep paid checkout disabled while applying this patch.
2. Copy the `public/` and `functions/` paths from the ZIP into the corresponding locations in your GitHub repo. Replace matching files, leave all other files untouched.
3. Commit and push with GitHub Desktop. Check Cloudflare Pages Production deployment.
4. Check homepage, signup, employer Plans, Admin Plans, Analytics (dark and light themes), Terms, Privacy and Contact on mobile/desktop. Refresh installed app if old CSS is cached.
5. Log into Admin → Compliance to complete and publish the legal controller/business name, business address, company registration (if any), and support/privacy contact. These are currently unknown; the legal pages deliberately display placeholders rather than inventing company information.
6. **Before live paid launch**, get Irish legal/tax review of subscriptions, VAT-inclusive/exclusive price disclosures, B2B/consumer cancellation and withdrawal rules, business operator identity, GDPR processor agreements/international transfers, retention schedule and cookie consent requirements. Confirm existing Stripe webhook automated renewal/cancellation handling; manual Restore is not enough.

## Important
These are updated working legal documents, NOT a certification that your launch complies with every Irish or EU legal requirement. No refunds or VAT automation was added to the backend. No payment settings, quotas, Stripe credentials, product images or logos were changed. Stripe live billing remains under the existing Admin switch.

## Files
- `public/login.html`
- `functions/_lib/policy.js`
- `public/index.html`
- `public/contact.html`
- `public/terms.html`
- `public/privacy.html`
- `public/children.html`
- `public/cookies.html`
- `public/rights.html`
- `public/sw.js`

## Checks
- Local HTML and JavaScript syntax verified during packaging.
- Existing Cloudflare Functions count preserved; no files removed.
