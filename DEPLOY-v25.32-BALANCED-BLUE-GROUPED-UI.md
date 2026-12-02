# Deas Jobs v25.32 — balanced blue and fewer boxes

## Baseline and scope
This **update-only** patch is built directly from the v25.31 Neutral Theme / Admin Cleanup release. It changes public-facing HTML/CSS, selected on-screen layout markup, and the PWA cache name. It does **not** replace or modify Cloudflare Functions, D1 tables, subscription logic, pricing, job posting, authentication, user records, or permissions.

## Design changes
1. **Slightly more blue:** Key actions, active navigation, funnel bars, focus rings, and job-image panels use a muted steel-blue (`#51799D` dark / `#4F7698` light). The background remains charcoal/slate. No return to bright cyan or extensive blue panels.
2. **Fewer little boxes:** Admin's three tiny Growth, Risk and Analytics teaser cards become one three-button Quick access strip. Analytics KPI cards share one surface; conversion and activity metrics and rank statistics lose their individual frames. The employer plan comparison becomes one vertically divided list rather than six separately framed cards. The three jobseeker dashboard stats share one panel. The public homepage's three feature tiles become one grouped surface.
3. **Settings regrouped:** Appearance + Language are one Preferences panel; Notifications + Support are one Notifications & support panel. Settings uses four top-level groups instead of six. Existing controls and links are retained.
4. **Deliberate corners:** Main cards (11px), job cards (13px), buttons (8px) and sheets (rounded top corners) are softened. Header, bottom nav, individual list rows, tabs within stat strips and section separators stay square. Original circular logo is preserved.
5. **Consistent pages:** Contact and public legal documents receive the matching restrained blue and mild card rounding; no text of the legal documents was rewritten.

## Install with GitHub Desktop
1. Back up or commit the current Production repository (v25.31).
2. Extract this ZIP locally.
3. Copy **only** the included `public/` files into the matching paths in your existing repository. Replace matching files, but **do not delete other files or folders**.
4. Commit as `v25.32 balanced blue and grouped layout`, push, and confirm a successful Cloudflare Pages **Production** deployment.
5. Hard-refresh Deas Jobs, or close and reopen the installed app so the `v25.32` service-worker cache activates.

## Verify after deploying
- On Admin home, confirm **Quick access** buttons open Growth, Risk controls, and Analytics, and that Compliance and Launch remain hidden.
- On **Settings**, check the Preferences controls for theme and language, notifications, support links, account actions, and logout; all must still work.
- On **Employer → Plans**, check Free, Silver, Gold, Platinum, Diamond, Ultra in one list. Verify current-plan badge, job allowances, paid Subscribe buttons and Restore subscription, without making another Stripe purchase.
- On **Admin/Employer → Analytics**, check KPI grouping, headings, colours, values and CSV export.
- On jobseeker swipe screens, verify cards, photos, and action buttons fit an iPhone viewport.
- Check Light / Dark appearance, signed-out log-in, the public homepage, Contact, and published legal pages.

## Validation and operational notes
- Embedded JS syntax (`node --check`), PWA service worker syntax, HTML/CSS parsing and ZIP CRC integrity were validated locally.
- No database migration or Stripe changes are required.
- This patch has **not** been deployed or functionally exercised against the production Deas Jobs environment. A full real-browser screenshot could not be completed in this environment; visually inspect on desktop and a phone before announcing the design as finished.
- Aesthetic grouping does not remove any subscription, compliance, or legal records. The Compliance/Launch tabs stay hidden per v25.31; operational GDPR processes remain the responsibility of the operator.
