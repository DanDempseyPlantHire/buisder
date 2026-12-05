# Deas Jobs v25.42 — Jobseeker applications & popup contrast

## Changes
- Jobseeker → Applications: removed the full multi-stage progress strip and expandable application timeline. Only the current status is shown on each card.
- Jobseeker → View application: removed duplicate stage strip and timeline; added one clear current-status indicator.
- Jobseeker → Messages: corrected text and outline button contrast.
- Modal/sheet popups: corrected headings, explanatory text, form labels, notices, input text and incoming/outgoing message contrast in Dark and Light modes.
- Toast notifications: corrected text and background contrast (including confirmation of accepting privacy terms).
- Employer → Applicants: **not changed**. Employers retain normal application-stage progression and direct job offers.
- App service-worker shell cache version incremented so installed apps pick up the newer HTML and CSS.

## Install (update-only)
1. Copy `public/login.html` and `public/sw.js` into the same paths in the existing GitHub repository. Do not remove any other files.
2. Commit and push with GitHub Desktop.
3. Confirm a successful Cloudflare Pages Production deployment.
4. Hard-refresh desktop (Ctrl+Shift+R). For an installed PWA, close/reopen it to activate the updated service worker.

## Live checks
- Sign in as a jobseeker and open Applications. Confirm one current-stage badge is visible, not all stages or a timeline.
- Open View application: confirm current status is shown once; offer and withdrawal options still work.
- Select Messages: verify text, message bubbles and input are legible in Dark and Light modes.
- Open Privacy settings / Terms acceptance: verify modal/confirmation text and toast are readable.
- Sign in as employer: confirm shortlist/interview/offer actions are still present and direct offer still works.

No database migrations, backend Functions or Stripe changes.
