# Phase 6C — Treasure workflow and mobile refinement

## Findings and changes

The previous creation screen required two separate map selections. The outdoor flow now accepts one hiding pin, a device fix or the isolated lab's test location. A trusted RPC creates a displaced public search centre and validates the entire circle against the approved campus and placement areas. The creator sees the resulting area before **Confirm Location**, **Review Treasure** and **Publish Treasure**. The pin can be moved by tapping, dragging or using arrow keys while focused. Panning the map leaves the pin unchanged. The default radius is 30 m, with a 5–100 m range and 25–50 m guidance.

Indoor listings were explicitly filtered out of Explore Map. The authenticated Explore RPC also constructed a separate projection without building labels or verified positions. Explore now uses the shared safe projection and renders indoor listings at independently verified building positions, with grouped markers and building/floor details. Listings without a verified position remain in the list with an explanation. Both placement types count toward the available total. A building marker represents a building, and makes no room-level GPS claim.

The building selector searches approved records. Ground and Floors 1–12 are available as approved choices or review requests, alongside a custom level and optional room text. Administrators can review new building/level names after independent verification. Approval does not create a map position or approve a campus boundary. There are no independently verified real KL building positions in the current data. The real campus remains provisional and publication remains blocked.

The owner lab now has four synthetic footprints, four building choices and Ground–Floor 12 options. Its test position is explicitly simulated and restricted to the lab. Existing owner treasures were retained. Synthetic positions are never substituted for real buildings.

## Security and operations

`preview_treasure_zone` stores the exact point and a short-lived, caller-bound preview privately. The public projection contains the displaced centre and radius only. Publication references the preview identifier through the idempotent publisher, and direct access to the old publisher is revoked. Previews expire after ten minutes, are rate limited and are removed by the trusted maintenance job. Run `scripts/maintain.mjs --execute` only in the existing trusted operator environment.

Indoor requests are private, validated, rate limited and visible only to campus administrators. Operator-created, expiring lab test identities cannot access real campuses. The owner account and its existing lab records remain untouched. No public signup, paid service, real campus approval or external email integration was enabled.

The migrations applied to the approved development project are `20270102000800_location_workflow`, `20270102000900_indoor_review` and `20270102001000_explore_card_projection`. The last migration corrects the separate Explore projection. Previously applied migrations were not edited.

## Installation findings

The original listener was mounted in a React effect and could miss an early `beforeinstallprompt` event. The browser can also legitimately decline to provide an event, including when the app is already installed. The exact cause on the owner's phone was not established. A small same-origin script now captures and retains the one-use event before React starts. The install button calls it during the click gesture, and `appinstalled` or standalone mode hides the control. Android, iOS and desktop receive separate fallback guidance when no event is available. Dismissing the banner suppresses repeat suggestions on that browser.

## Mobile screenshots

These are actual 390 px Chromium screenshots of the local application with fictional, mocked service responses. They show the original and revised interfaces and contain no owner data. The baseline was captured from the previous Git revision. They do not establish physical Android behavior.

| Before | After |
| --- | --- |
| ![Previous two-point selection](screenshots/phase6c/outdoor-before.png) | ![Single pin and generated zone](screenshots/phase6c/outdoor-after.png) |

The capture script is `scripts/capture-phase6c.mjs`. It accepts a source directory and `before` or `after` and starts an isolated local Vite server.

## Verification

Transactional hosted checks cover private previews, unauthorized access, lab isolation, indoor read projections, duplicate claims and existing owner-lab and Phase 4A protections. The SQL fixtures roll back. `supabase/tests/verify_phase6c.ps1` runs the hosted browser journey using unique, expiring lab-only accounts and removes its own records and images afterward. Browser geolocation in that test is simulated. See the completion record below for the actual run results.

The hosted Chromium run passed outdoor touch selection, device-location simulation, test location, radius changes, image upload, indoor custom-location requests, publication, map and list visibility, counts, second-account claims and archive updates. The final run also checked the actual preview requests produced by the two location actions. Duplicate claims were rejected. Cleanup reported success, and a subsequent database count found zero temporary accounts, zero lab test identities and the two pre-existing lab treasures. The real campus remained provisional.

TypeScript, ESLint, the production build, 33 application unit tests, 5 location-lab tests, 3 image tests, Edge Function checks and the secret scan passed. The 30-test browser suite covered 360, 390, 768 and 1440 px layouts. A targeted map-pan check also confirmed that panning did not request a new pin. The PWA suite passed 2 tests and the production release suite passed 4. An ambiguous release-test selector was corrected and rerun. A duplicate guest location warning found during hosted verification was removed and the browser suite rerun.

Hosted public checks passed at 390 and 1440 px for the live gate, map views, synthetic proximity denial, deep links, manifest, offline shell and denied location permission. No browser errors were observed. The hosted application verification used the build at `a2e589b`.

The native installation event was simulated in automated tests. A physical Android native-prompt and GPS check remains for the owner. The production build retains the existing large MapLibre chunk warning.

## Owner Android test

1. Open [UNFOUND beta](https://unfound-beta.pages.dev) in Chrome and refresh. Accept the app update if prompted, then sign in with the existing creator account.
2. Open **Profile → Owner test lab → Open test lab**. The synthetic map and lab banner should be visible. Use **Use Test Location** to centre the map and show the simulated explorer.
3. Select **Hide**, add a title, story and clue, and continue to location. Choose **Outdoor**, tap once or use **Use My Location** only if testing within an approved real campus. In the synthetic lab use **Use Test Location** instead. Adjust the radius, wait for the search area, then select **Confirm Location → Review Treasure**. Confirm safe placement and publish. Store the discovery code privately.
4. Repeat with **Indoor**, search for a fictional building, choose an approved floor and optionally enter a permitted room. Try **Other Building** or **Other Floor or Level** to submit a review request. Unapproved locations cannot be published.
5. Return to Explore. Check both marker types, counts, the List view and building/floor labels. Use an authorized second account in the lab to claim with the code and check Archive. Delete only your test listings through the lab controls when finished.
6. In Chrome, use **Install UNFOUND** if offered. If Chrome supplies a native prompt, confirm it. Otherwise follow the Android menu instructions. Open the installed app and confirm the install controls are hidden. Report the Chrome version and whether the app was already installed if the native prompt is absent.

The lab cannot validate physical GPS accuracy. Real campus publishing still requires explicit boundary and placement approval, independently verified building positions and on-device field testing.
