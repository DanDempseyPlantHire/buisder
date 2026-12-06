# Deas Jobs v25.47 — Remove Shortlisting (Update-only)

## What changes
- Removes the **Shortlist** and **Remove from shortlist** actions from employer applications and applicant detail windows.
- Employers can now **Invite to interview** directly from **Applied**, or **Send offer now** without an interview.
- Removes shortlisted counts, funnel stages, rates, exported CSV metric and jobseeker wording; keeps all other recruitment actions and current-status displays.
- Removes the server-side shortlist/remove_shortlist actions, so obsolete clients cannot create a new shortlisted status.
- Converts only current `shortlisted` application statuses back to `applied`. **Historical application_status_history audit events are retained** and shown as “Application reviewed” rather than deleting audit records.

## Deploy (database first)
1. Back up the Production D1 database in Cloudflare.
2. In Cloudflare D1 → Production database → Console, execute `migration-v25.47-remove-shortlisting.sql`. This is repeat-safe.
3. Copy the `public` and `functions` folders from this patch over matching repository paths. Keep all other files.
4. Commit/push with GitHub Desktop; verify Cloudflare Production deploys successfully.
5. Close/reopen the installed app or hard-refresh the browser to update the service worker cache.

## Test
- New employer application displays **Applied**, **Invite to interview** and **Send offer now**, with no Shortlist action.
- Interview invite works directly from Applied; candidate sees the invitation and can accept/decline.
- Direct offer works from Applied; offer acceptance and mark hired continue unchanged.
- Existing formerly shortlisted applications show Applied after migration and can progress to Interview or Offer.
- Employer analytics/export show no shortlisted metric; no new shortlist notifications are sent.
- Underlying historic audit data and older already-sent emails are not erased.

## No changes
Stripe, subscription prices, job allowances, applicant-list neutral order or filtering policy, jobseeker application stage presentation, and database schema remain unchanged.
