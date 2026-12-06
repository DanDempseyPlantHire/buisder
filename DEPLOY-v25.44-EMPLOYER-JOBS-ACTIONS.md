# Deas Jobs v25.44 — Cleaner Employer Job Actions

Based on v25.43, with the Jobs section changed only. No database or backend changes.

## Changes
- Each employer job card shows the primary **See applicants** button and a **Manage job** disclosure next to it.
- Inside **Manage job**, all existing available actions remain: Edit job, Promote/Remove promotion, Urgent Boost (€29.99 / 7 days), Pause, Close and Reopen.
- Status, promoted and urgent badges remain visible without opening the menu.
- Buttons are arranged in a compact two-column grid; very narrow screens use one column.
- Job functionality, subscriptions, ranking and application processing are unchanged.

## Deploy (update only)
1. Extract the archive.
2. Replace `public/login.html` and `public/sw.js` at the matching paths in your existing GitHub repository.
3. Commit and push via GitHub Desktop.
4. Check Cloudflare Pages Production deployment succeeds.
5. Close/reopen the app or hard refresh. Sign in as employer, open **Jobs**, and inspect an active, paused and closed job.

## Verify after deploying
- **See applicants** works without expanding the menu.
- **Manage job** expands and collapses independently for each listing.
- Edit, Promote / Remove promotion, Urgent Boost, Pause, Close, Reopen show up for the correct job states and still work.
- Active Urgent Boost badge remains shown; purchase button is not offered while a boost is active.
- Check at mobile and desktop widths and in light/dark themes.

## Validation
Checked JavaScript syntax from inline scripts and the Service Worker, confirmed original action-handler expressions are preserved, and verified ZIP integrity. This has not been tested against live production accounts.
