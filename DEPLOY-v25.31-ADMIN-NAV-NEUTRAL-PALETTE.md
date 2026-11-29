# Deploy v25.31 — streamlined Admin navigation and neutral palette

## Scope
- Hides **Compliance** and **Launch** tabs from Admin navigation and removes the corresponding Admin dashboard cards.
- Admin navigation now has 11 items and a compact 4-column layout.
- Blocks navigation to these hidden tabs through the front-end `setTab` helper; stale tab state falls back to Admin.
- Adjusts dark mode to charcoal/slate surfaces, muted steel-blue controls, and neutral borders. Light mode uses near-white/slate.
- Applies matching colours to the public homepage, Contact, and published legal pages. The supplied Deas Jobs logo is unchanged.
- Updates the service worker cache identifier so current assets refresh.

## Safety and compatibility
- UI-only change: no modifications to Stripe checkout, job postings, user records, backend endpoints or D1 schemas.
- Existing compliance records, privacy requests and launch data are **not deleted**. Their admin entrypoints are hidden. The public data-rights and legal pages remain available.
- **Operational warning:** With the Compliance dashboard hidden, there is no visible administrator workflow for reviewing rights requests, complaints and incidents through that dashboard. Arrange an alternative monitored process to meet privacy obligations; hiding the tab does not remove those duties.
- No database migrations. Do not delete the Functions folder or any previous files.

## Installation
1. Back up your currently deployed GitHub repository.
2. Extract this update-only archive.
3. Copy the `public/` files from the archive into the same paths in your existing repository, replacing matching files. **Do not remove other files.**
4. Commit and push using GitHub Desktop.
5. Confirm Cloudflare Pages Production deployment succeeds.
6. Hard-refresh or close and reopen installed app so the v25.31 service worker cache takes effect.

## Verification
- Log in as Admin: bottom navigation has no Compliance or Launch buttons. Admin home has neither shortcut card. The 11 remaining tabs still work.
- Check dark and light Appearance settings on Admin, Employer and Jobseeker accounts, particularly job cards, Analytics, Plans and Settings.
- Check public home, Contact, Terms, Privacy and data-rights pages for text contrast.
- Test an existing employer billing plan screen to ensure no accidental billing change.
- Check Stripe Test/Live configuration independently before allowing paid checkout.
