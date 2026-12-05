# Deas Jobs v25.40 — Notifications Page, Desktop Navigation, Settings and Languages

## Files changed (update-only)
- `public/login.html` — Notifications now renders as a full app tab (no modal), includes mark-all-as-read, unread badges, sanitised notification text and application-link navigation; fixes desktop footer and Settings label alignment; hides obsolete analytics release note.
- `public/i18n.js` — expands Irish and Spanish translations for notification, settings, analytics, jobs, plans and other common controls; translates theme option labels without changing their values.
- `public/sw.js` — changes the offline shell cache version so refreshed clients receive updated assets.

## Deployment
1. Extract the ZIP and overlay its `public` files onto the matching paths in your existing GitHub repository. Do not delete other files or folders.
2. Commit and push using GitHub Desktop.
3. Confirm Cloudflare's Production deployment completed successfully.
4. On desktop check the footer is flush with the browser bottom, including Admin (multiple rows).
5. On mobile and desktop click **Notifications**: a full page should open, the tab should highlight, individual notifications should mark read and mark-all should stay on that page.
6. In Settings, check Theme / App language alignment in Dark and Light modes, then switch to Gaeilge and Español; confirm translated labels on Settings, Notifications, Analytics, Plans and Jobs. User-generated job titles and messages deliberately remain in their original language.
7. On Employer Analytics verify the historical `Job-view analytics start from v16.` note no longer appears.

## Scope
Frontend only. No database migration or backend Functions. No changes to Stripe or hiring permissions. Existing notifications remain in the database; no data was removed. UI translations cover common app strings but not arbitrary employer/jobseeker authored content or every legacy admin workflow.
