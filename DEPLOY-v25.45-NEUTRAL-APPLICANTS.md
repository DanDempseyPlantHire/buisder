# Deas Jobs v25.45 — Neutral employer applicant list

## Changes
- Employer Applicants now displays **all** applications returned for the employer. Removes UI filters for job and stage, including the default active-only restriction.
- The backend applicant query no longer has ORDER BY created_at DESC. No applicant ranking or prioritisation is applied.
- The **See applicants** action now opens the full applicant list instead of silently filtering to the job.
- Current application stage, job title, employer hiring actions and expandable details remain.
- Existing user-block safety exclusions remain in the database query; this is intentional.

## Important note
SQL does not guarantee any stable display sequence without ORDER BY. This removes intentional sorting; it does not produce a mathematically order-free or randomised list. Repeated reads may appear in a different order. No applicant scoring or pay-for-priority is implemented by this patch.

## Deploy
1. Extract the ZIP and overlay the included public and functions files into your existing repository.
2. Commit/push to GitHub and confirm the Cloudflare Pages production deployment.
3. Refresh the installed app; the service worker cache has been bumped.
4. Test with multiple applications across jobs and stages, and confirm the same full list is visible via Applicants and via See applicants.

No database migration. No Stripe, job subscription, offer, interview, or notification changes.
