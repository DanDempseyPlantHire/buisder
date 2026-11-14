# Deas Jobs v25.24 — Employer Plans Tab and iPhone Header Fix

## Changes

- Replaced the employer **API tools** tab with **Plans** (card icon).
- Plans opens the **existing** `billing` view, showing current plan, available plans, Stripe checkout when enabled, and the customer billing portal when available.
- Removed employer navigation access to API key creation/management; existing backend integration routes and any existing keys are **not revoked** by this presentation-only patch.
- iPhone employer screens now reserve notch/safe-area spacing once, not twice, and the sticky header stays aligned within the app.
- Switching employer tabs resets inherited page scroll position, preventing the new page's header from initially appearing clipped.
- No changes to Stripe configuration, database or public homepage.

## Deploy (update-only)

1. Extract the ZIP outside your repository.
2. Copy `public/login.html` and `public/sw.js` to the corresponding paths inside your **existing** Deas Jobs repository; replace these two files only.
3. Commit and push the update using GitHub Desktop on your production branch.
4. Verify the correct Cloudflare Pages **Production** deployment on deasjobs.com.
5. Close and reopen the installed iPhone app if it continues showing cached UI.

## Test

1. Sign in as an employer. The bottom bar should show **Plans** and no longer **API tools**.
2. Open Plans; confirm current plan, available plans and the checkout/payment portal buttons appropriate to the billing configuration.
3. Check Dashboard, Post job, Applicants, Plans, Business and Settings on an iPhone with a notch. The header and the first line of content should not be cut off.
4. Scroll down in Plans, then switch to Dashboard and back; both should open at the top.
5. Check jobseeker and admin tabs still work.

**No new Functions, database migration or payment setup required.** This patch assumes v25.23 is already installed and its D1 migration has been applied.
