# Phase 6E — Discovery and two-person acceptance

## Scope

The publication confirmation now explains how to attach the one-time discovery code to the object. It offers copying, secure-storage reminders, and links to the listing and Explore. The claim screen accepts pasted hexadecimal codes with whitespace or hyphens, shows verification progress and errors, and only reports success after the server responds.

The existing treasure and claim lifecycle remains in use. Read models expose confirmation requirements, pending status and the current user's claim status without exposing code verifiers or claimant identities. Explore, details and personal collections refresh periodically while open. A creator can review pending claims in My Treasures. Guest history is scoped to the signed guest session and is lost when that session ends.

## Isolated acceptance accounts

An authorized home-campus administrator can create a private, single-use manual invitation from Profile → Owner test lab. The recipient sets their own password. The invitation expires after 30 minutes; the resulting account has seven days of explorer-only access to the synthetic lab. It receives no real-campus membership or administrator role. Server-side checks enforce this scope and block publication by the explorer. The administrator can revoke access in Profile. No email provider is used.

The existing permanent creator invitation flow and administrator account are unchanged. A new invitation requires an unused email. Revocation prevents further protected lab access, including from an existing session. Expired lab accounts and private invitation records need operator retention review and cleanup; revocation does not delete an Auth account.

## Database and services

The following additive migrations were applied to the approved development project.

- `20270102001200_discovery_status.sql` adds safe lifecycle fields and signed-guest history.
- `20270102001300_lab_invitations.sql` extends the manual invitation workflow for the isolated lab.
- `20270102001400_lab_explorer_permissions.sql` enforces explorer-only publication restrictions.

The existing access-gateway function was updated for lab invitations and guest history. It retains the existing origin, authentication, rate-limit and signed guest-request controls. No real-campus boundary was approved.

## Screenshots

The following captures use a local Playwright mock with fictional content and a synthetic code. They contain no hosted account data.

![Publication confirmation](screenshots/phase6e/publication.png)

![Claim screen](screenshots/phase6e/claim.png)

## Verification

TypeScript, ESLint, production build and unit tests passed. All 33 browser tests, four PWA tests and four production-release tests passed. The browser tests cover the invitation controls, explorer-only navigation, grouped code input and mobile/desktop lab workflows.

Rollback-only hosted SQL tests passed for lifecycle, private projections, unauthorized confirmation, guest isolation, lab invitation scope, replay and explorer publication denial. The hosted concurrent-claim check passed with one winner. Gateway checks rejected unauthorized operations and disallowed origins. The real campus remains provisional.

The legacy guest integration suite stopped at its existing safety guard because it would approve fictional geography on the beta project. No bypass was used. Valid guest history is covered by the release-browser mock; live guest access still requires an eligible, approved campus. The lab does not accept guests.

The hosted two-account Chromium test passed outdoor and indoor publication, map/list visibility, image handling, invalid and grouped valid codes, duplicate denial, creator confirmation and archive updates. Its run-specific accounts, treasures and images were removed. A subsequent inventory found zero Phase 6E test Auth accounts. The existing Phase 6D SQL and Phase 6A rate-limit regressions also passed.

The public beta check passed at 390 and 1440 pixels, including deep links, map modes, denied geolocation, manifest and offline shell. No browser errors were observed. The application release `06941cf` was verified on the canonical Cloudflare hostname. The remaining documentation-only release is verified separately.

The invitation's authorization, single-use redemption and explorer restrictions were tested in a rolled-back database transaction and with browser mocks. A real invitation handoff between two physical devices remains to be checked by the owner. No email delivery is involved.

See [the two-person guide](TWO_PERSON_TESTING.md) for physical Android testing. Physical acceptance remains outstanding.
