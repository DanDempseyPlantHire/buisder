# Deas Jobs v25.35 — Employer Jobs tab

## Overview

- Renames employer **Post job** bottom tab to **Jobs** (existing internal route remains `post`, so bookmarks and internal state continue to work).
- Groups remaining Standard and Promoted active-listing allowances into a live usage summary calculated from `state.commercial.account` and `state.commercial.usage`.
- Adds posted jobs to the Jobs tab, including edit, applicant, promote/demote, pause, close and reopen actions.
- Adds a Post an opportunity section with Job and Work experience buttons that open the existing posting form inline.
- Jobs that use every available active slot show a plan-upgrade prompt. Existing server-side quota enforcement is untouched.
- Employer dashboard retains high-level numbers and links to Jobs; the full list now has one home.
- After posting, the app returns to the Jobs list and updates the allowance count from the server.
- Adds Irish/Spanish translations for new short headings and buttons.

## Install

1. Back up your currently deployed repository files.
2. Extract this UPDATE-ONLY ZIP.
3. Copy **public/login.html**, **public/i18n.js**, and **public/sw.js** over the same files in your GitHub repository. Do not delete other files or folders.
4. Commit/push using GitHub Desktop; confirm Cloudflare Pages Production deployment succeeds.
5. Fully refresh the app or reopen the installed PWA to clear shell cache.

## Verify

1. Login as employer: bottom tab should say **Jobs**, not Post job.
2. On Jobs, confirm your current subscription name and remaining Standard/Promoted counts. Free should show 1 Standard, 0 Promoted when no active listings. Silver should show 1 each. Ultra should show Unlimited.
3. Post a Standard job; confirm it appears under Posted jobs and the remaining count decreases by one.
4. If your plan allows it, post a Promoted job; confirm promotion and correct remaining count.
5. Edit, pause, reopen, promote/unpromote and view applicants for a listed job; confirm counts refresh after changes.
6. Confirm the Dashboard shortcuts open the new Jobs page with posting form expanded.
7. Check 360px mobile layout, and test dark/light themes plus English/Irish/Spanish text.

## Technical notes

- No backend Functions or D1 migration changes. Uses the existing verified commercial snapshot and server-enforced allowances.
- `activeJobLimit` is the total active limit including promoted jobs; Standard allowance = activeJobLimit - featuredJobLimit. A negative limit means Unlimited. Work experience shares the same total pool.
- Active counts exclude paused and closed jobs. If your plan has no available slots, new-post buttons are disabled, but existing listings remain manageable.
- This patch was checked using Node JavaScript syntax verification, targeted code assertions and ZIP integrity. Live end-to-end testing against your Cloudflare/D1 account was not performed.
