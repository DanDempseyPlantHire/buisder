# Deas Jobs v25.39 — Compact Employer Applications + Direct Offers

## Files updated
- `public/login.html`: employer application cards show name, job, **current stage only**, and a quick Offer button. Candidate details, history, messages, shortlisting, interviews and management actions are under an expandable **Application details** section. Full applicant modal also shows current stage rather than a full stage ladder. Candidate swipe/applications screens otherwise unchanged.
- `functions/api/applications/[[path]].js`: employer offer endpoint now permits direct offers from all open application stages (including Applied), while preserving employer ownership validation, required role/pay/start date fields, candidate response safeguards and notifications. Pending legacy interview invitations are made non-actionable on offer.
- `public/i18n.js`: added new Irish and Spanish UI labels.
- `public/sw.js`: refreshed shell cache version.

## Deployment — update only
1. Back up or commit the existing app files in GitHub before changing them.
2. Extract ZIP and overlay **only** the included `public` and `functions` files at their exact paths; do not delete any other files or folders.
3. Commit and push with GitHub Desktop. Check Cloudflare Pages **Production** deployment succeeds.
4. Open an employer account and the **Applicants** tab: verify current stage, direct Send offer button and expandable Application details. Test an application at **Applied** stage and a separate application at **Interview complete**. Candidate must receive an offer and be able to accept/decline.
5. Verify an accepted offer can be marked Hired, and that withdrawn, unsuccessful, hired and accepted-offer applications cannot receive new offers.
6. If there are old open interview invitations, verify a direct offer supersedes an outstanding pending invitation; interview response must no longer move the application back from Offer made.
7. Verify shortlist, interview, messages, view applicant, history and Closed filter still work after expansion. Check mobile layout and Light/Dark modes.

No D1 migration. Stripe, plans, allowances, pricing and job matching unchanged. Cloudflare Functions file count unchanged (one existing backend module replaced).

## Important
The offer flow uses existing role/pay/start-date validation. The app does not create employment contracts or determine whether the job is suitable for 16–17-year-olds; employers must still comply with relevant employment requirements. Local syntax and static checks do not substitute for a live Cloudflare + D1 integration test.
