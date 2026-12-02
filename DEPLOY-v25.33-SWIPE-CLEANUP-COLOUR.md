# Deas Jobs v25.33 — more colour, simpler swipe feed

## Scope
This update-only ZIP is built directly from v25.32. It modifies **public/login.html**, **public/index.html**, and **public/sw.js** only. **No Functions, D1 migrations, Stripe code, job allowances, or subscription settings are changed.**

## Design changes
- Add a small increase in blue contrast on key buttons, active tabs and highlights; keep the charcoal/slate surfaces and existing Light/Dark preference.
- Introduce restrained teal for the Apply action, green for the match score, and gold for Promoted labels. These colours have a functional meaning, not decorative tiles.
- Replace multiple swipe page rows (filters/heading/action controls/progress) with a single toolbar showing **Jobs / Work experience**, number available, Filters and **More**.
- Move **Undo swipe**, **Refresh jobs** and **Show skipped** into the More menu; no functions are removed.
- Reduce each swipe card to a hierarchy of job title, company, location, pay, hours, compact secondary facts, and a short description preview. Full experience, start-date information, all matching reasons and full description remain in the **Details** modal.
- Retain the original employer logo, Promoted identification, match score, Skip/Details/Apply controls and left/right swipe gesture.
- Keep small-screen layout aligned with existing phone viewport-fit logic; preserve safe areas and bottom navigation.

## Deploy (GitHub Desktop)
1. Back up or commit the current v25.32 repository.
2. Extract ZIP and overlay only included public files into their matching paths in the existing repository. **Do not remove any other files/folders.**
3. Commit as `v25.33 simplify swipe and enrich accent colour`; push.
4. Check Cloudflare Pages Production deployment. Refresh the browser or reopen the PWA to load the v25.33 service worker cache.

## Checks after deployment
1. Jobseeker → Jobs: confirm top toolbar, correct count, single role card, logo, title, pay, hours and short description; test Skip, Details and Apply using a test job only.
2. Jobseeker → Work experience: ensure only those opportunities display; check the same controls.
3. More menu: verify Refresh, Undo (after a swipe) and Show skipped (when applicable). Check Filters and the active-filter indicator.
4. Swipe left/right on an iPhone-sized screen and verify the action buttons fit without clipping (including a small 360 × 640 viewport).
5. Open Details to confirm the full listing and matching reasons are still available.
6. Confirm Light/Dark modes, employer Plans/Stripe, admin and public homepage retain their current functionality.

## Local validation / limitations
HTML/CSS parsing, embedded JavaScript syntax, service-worker syntax, swipe-card snapshot checks, and ZIP CRC tests were run. No production deployment or real Stripe subscription was made. Test real-device touch interactions and existing account sessions on production after deploying.
