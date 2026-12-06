# Deas Jobs v25.46 — Update-only patch

## Changes
- Jobseeker swipe-card “% fit” label becomes “Preference score: X%”.
- Job details “Why it fits” becomes “Why you’re seeing this”.
- Jobseeker availability filter displays “Use my availability” while keeping the existing internal “Match profile” value, filtering and ranking unchanged.
- Employer Jobs > Manage job expands across the full width of the job card. Its action buttons fill equally sized cells; the last odd button spans the remaining width. No actions removed.

## Deploy
1. Unzip and replace only `public/login.html` and `public/sw.js` at their exact GitHub repository paths.
2. Commit/push with GitHub Desktop; confirm Cloudflare Pages production deployment.
3. Refresh browser or fully reopen PWA to load the updated service worker.
4. Check jobseeker feed and Filters > Availability, then Employer > Jobs > Manage job at mobile and desktop widths.

No database migration, Stripe or backend changes.

## Checks
- Inline JavaScript and service-worker syntax passed `node --check`.
- Key wording, unchanged rank comparator, job-management handlers and CSS full-width rules verified.
- Production/live visual test not performed.
