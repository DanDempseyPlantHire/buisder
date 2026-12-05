# Deas Jobs v25.41 — Employer hiring stages + promoted jobs explanation

## Files changed (update-only)
- `public/login.html` — Bring next available employer hiring action back to the compact application cards, preserving direct-offer shortcut and the existing collapsible application details/history; add promoted-jobs explainer in Employer → Plans.
- `public/i18n.js` — Irish/Spanish translations for new text.
- `public/sw.js` — Increment service-worker cache key to refresh installed PWAs.

## No changes
- No API or database schema changes. The existing interview, shortlist, offer and hired endpoints are unchanged.
- Employer plans, prices, allowances, Stripe payments, and candidate stage timeline are untouched.

## Installation
1. Extract the ZIP. Copy the three `public` files into matching paths in your existing GitHub repository, **replacing only these files**.
2. Commit/push in GitHub Desktop; check Cloudflare Production deployment succeeded.
3. Force-refresh the website or close/reopen the installed app so the updated service worker can refresh cached files.

## Acceptance checks
1. As an employer, open **Applicants** for a fresh application. It must show **Applied**, **Next step → Shortlist candidate**, and **Send offer now**.
2. Shortlist the applicant. It must show **Shortlisted**, **Invite to interview**, and **Send offer now**.
3. Invite to interview. While waiting for the candidate, the card shows the current **Interview invited** stage and a waiting message; rescheduling remains under **Application details**.
4. After the candidate accepts the interview, use **Mark interview complete**, then **Send offer**; alternatively send a direct offer at an earlier open stage.
5. After candidate acceptance, **Mark as hired** must remain available. Closed applications must not show new offer controls.
6. Expand **Application details** to view candidate data, messages, history, and other actions; ensure stage history on jobseeker side is unchanged.
7. Under Employer → **Plans**, expand **What is a promoted job?** and confirm the wording that a promoted listing uses a total active-job slot as well as a promotion allowance.
8. Check both Dark/Light modes and Irish/Spanish languages.

## Notes
A candidate must accept an interview invitation before it can be marked completed, and must accept an offer before they can be marked hired. Sending an offer directly skips only optional shortlist/interview steps, not the candidate's acceptance of an offer. This patch changes the employer interface only; previously submitted application records are preserved.
