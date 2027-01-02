# Phase 6D — Indoor selection and installation

## Indoor workflow

The separate search and select controls are replaced by one keyboard- and touch-operable building combobox. It opens with the available approved records, filters as the user types and always offers Other Building. Searching leaves the current selection intact until another option is chosen. Ground, Floors 1–12, Other Floor or Level, and the optional permitted-room description remain available.

An administrator in the isolated owner lab can place a new fictional building on its synthetic map. The server checks lab administrator membership, the approved synthetic area, name uniqueness, and a creation limit. It creates the building, its verified synthetic position and 13 floors in one transaction. The new building is available immediately. The RPC cannot create buildings on the real campus.

Other new buildings and floors go through the existing administrator review queue. Reviewers must independently verify the building and level. Real map positions require separate verification. A submitted pending draft is saved in browser-local storage under the current user and campus and can be restored for seven days. Expired entries are removed on the next access. It can be discarded or resumed after refreshing approved buildings. No exact hiding point is saved. Draft text, optional room description and compressed image remain on the device, so shared-device users should discard drafts when finished.

## Installation findings

The original app already registered an early before-install listener and called the retained event from a user click. When no event was offered, the button opened instructions. The browser controls whether it offers the native prompt. The owner's Android event availability and running revision were not observable remotely, so the cause on that device remains unconfirmed.

The previous installation flag persisted in local storage after installation, including after an uninstall. The new code relies on standalone display mode and the current tab's installation event. A normal browser tab cannot reliably detect whether a separate installed copy exists. When a native event is available, the Install button calls it directly. Otherwise the UI offers platform-specific installation help. Unsupported browsers cannot be forced to show a native prompt.

Service-worker registration now bypasses the HTTP cache for update checks and checks on startup and on return to the page, with a one-minute throttle. Updates still wait for the user's explicit action. The public build ID is included in the app and worker. Open [the diagnostic view](https://unfound-beta.pages.dev/explore?pwa-debug=1) to compare the running, deployed and controlling-worker versions and check for updates. This view is opt-in and contains no credentials or location data.

## Verification

The new migration `20270102001100_owner_lab_buildings.sql` was applied only to the approved development project. A rollback-only hosted test verified lab administrator creation, all 13 floors, a stored synthetic position, duplicate and outside-area rejection, student denial, anonymous execution denial and real-campus isolation. The Phase 6C hosted SQL regression also passed after its duplicate-request assertion was scoped to the test fixture.

TypeScript, ESLint, production build, 33 application tests, five location-lab tests, 32 browser tests, four PWA tests, four release tests and the release secret scan passed. The build retains the existing large MapLibre chunk warning.

Hosted Chromium verification on the first Phase 6D release passed lab-only building creation, Floor 12 selection, publication, map marker visibility and cleanup. The Phase 6C hosted regression passed outdoor and indoor publication, image upload, map/list visibility, claims, archive and cleanup. The public beta checks passed at 390 and 1440 px, including offline shell, deep links and denied geolocation. One public-check attempt timed out on the sign-in request button; the next run passed with no browser errors.

Fresh headless Chromium reported a secure context, a valid manifest and no installability errors. It did not offer a native installation event. This does not establish why Chrome on the owner's phone withheld the event. The first-load diagnostic view was updated to refresh when the worker takes control or an installation event arrives. Native events and standalone mode are simulated in automated tests.

## Final Android check

1. In Chrome, open the beta diagnostic link above while online. Check that the running, deployed and controller commit IDs match the reported deployed revision. Tap Check for updates. If an update is ready, finish any current work and tap Update now.
2. Sign in as the authorized owner, open the test lab from Profile, then open Hide → Indoor. Open Building, confirm the initial list, search for a partial name and try a no-match search. Select a fictional building, change the floor and add a permitted room description if desired.
3. Choose Other Building, enter a fictional name, place its marker on the synthetic map and create it. Select its floor, confirm the location, review and publish in the isolated lab. Return to Explore and verify the building marker, count and detail.
4. Return to a normal browser tab. If Install UNFOUND is shown, tap it and check for Chrome's confirmation. If only Installation help is shown, use Chrome's menu to install. Launch the installed app from the home screen and confirm installation controls are hidden. Record the diagnostic event status if the native prompt is absent.
5. Check the existing outdoor workflow remains usable. Leave the real campus boundary provisional.
