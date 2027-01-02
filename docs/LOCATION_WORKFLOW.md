# Location workflow simplification

> Historical record. [Phase 7A](PHASE_7A.md) supersedes individual building and floor approval. Campus-wide restrictions remain.

## Findings

The owner lab and KL University use separate memberships and policies. The real campus remains provisional with placement policy approval disabled. Its publishing restriction was therefore expected. The old indoor form required directory IDs, and the directory query only refreshed on explicit invalidation. An approved request could leave a text draft disconnected from the new IDs. The outdoor form only drew a zone after a server preview arrived, so a selected pin or changed radius could appear to have no radius.

The hosted inspection found an approved real-campus location request and a campus-scoped building record. Approval did not establish a verified map position. No real boundary, placement policy, or existing owner records were changed.

## Workflow

- The active campus mode is visible and remembered for the current browser tab. Authorized users can enter the isolated owner lab from the creation screen. Publishing still requires verified membership, publishing privileges, and approved campus policy.
- Indoor forms accept a building name, floor, optional public area and description. Verified directory names are suggested. The lab accepts fictional names without a review cycle. Real-campus names and floors require placement approval. Approval refreshes the scoped directory and reconnects matching drafts automatically.
- A placement-approved building without a verified position appears in the list. An authorized administrator can associate an independently verified position with an approved building. The server checks campus scope and boundary coverage. No coordinates are inferred.
- A private pin immediately shows a provisional radius on the creator's map. The server generates the offset public zone after PostGIS validation. The provisional center is never published. Boundary, approved-area, permission and rate-limit failures have separate messages.
- Pending indoor drafts remain in browser storage for up to seven days, scoped to the account and campus. Private outdoor coordinates are never stored in those drafts.

## Discovery code decision

New clients request eight random characters from an alphabet of 32 unambiguous symbols, giving 40 bits of entropy. Six characters provide 30 bits. With a 200-guess lifetime budget, the upper bound for a targeted uniform guess is about 1.9 × 10⁻⁷ for six characters, 5.8 × 10⁻⁹ for seven, and 1.8 × 10⁻¹⁰ for eight. Eight meets the chosen per-target bound of 10⁻⁹. This is a threat-model assumption, not proof against code disclosure.

Codes use PostgreSQL cryptographic randomness and a server-keyed HMAC-SHA-256 verifier. Existing 32-character SHA-256 codes remain valid. A shared limit covers authenticated and guest claims, with five attempts per treasure per ten-minute window, 500 attempts globally per hour, and a durable 200-attempt lifetime budget per treasure. Per-user and guest limits remain in place. Counters survive session renewal. Authenticated callers are charged before target lookup, and only authorized active listings are locked. Row locks and the existing claim constraints preserve atomicity. A deliberately exhausted budget can deny service to a listing. Investigate abuse and expire/recreate the listing when needed.

Older installed clients that omit the code version still receive a legacy code during rollout. Updated clients request version 2. This preserves their claim input compatibility. No raw code or exact hiding point is included in public projections.

## Verification and limits

The rollback-only hosted SQL checks cover synthetic text publication, approved-directory synchronization, map association permissions, preview validation, code compatibility, shared budgets and private projections. Ten SQL suites passed. The claim-related suites were repeated after the final lock-scope migration. All three migrations appear in hosted migration history.

TypeScript, ESLint, production build, 35 unit tests and five geographic tests passed. The browser suite passed 33 tests, followed by a separate passing mode-switch and refresh test. An initial browser run exposed a missing boolean in the test mock. Historical SQL tests also needed updates for the structured preview response, current quota and active-target claim behavior.

The hosted mobile lab journey passed with isolated creator and explorer accounts. It covered real-campus membership denial, outdoor preview and publication, unmapped indoor list visibility, mapped indoor markers, a two-account claim and archive, and two concurrent claim attempts with exactly one success. Temporary accounts, images and the run-specific building were removed. The hosted real-campus directory has one matching approved request and building/floor record. Real campus policy remains unapproved.

The canonical Cloudflare release for application commit `2950de5` passed public checks at 390 and 1440 pixels, including denied geolocation, deep links, map modes, manifest and offline shell. The real-campus approved-member UI was tested with a browser fixture. The hosted real-campus check used a lab-only account and confirmed access denial.

Physical-device GPS, the accuracy of any future real building positions, and campus approval remain owner review items. An independently verified position is needed before a list-only indoor building can appear on the map.
