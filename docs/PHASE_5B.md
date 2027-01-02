# Phase 5B — Map, performance and PWA

## Map decisions

Editorial Cartography (2D) is the default. The compact 2D / 2.5D control saves the preference on the device. Perspective loads on demand and uses the same OSM extract, with extrusions only where the source supplies a height or building levels. Level-derived heights are estimates, not surveys. Switching retains the camera center and zoom, selected treasure, search zones and location indicator. A failed perspective module falls back to 2D. Style A remains available through the development-only `mapStyle` query parameter.

The map uses zoom-dependent labels and collision handling. Overlapping photographic markers share a count and cycle through their treasures when selected. Search-zone outlines and device uncertainty remain separate. The map coverage and campus boundary remain provisional. No private hiding coordinates are added to the public map.

The mobile preview can be collapsed with its labelled control. Location monitoring starts only in the exploration flow, respects permission and secure-context restrictions, and stops on navigation or when the document becomes hidden. A high-accuracy watch runs for up to 30 seconds before switching to a lower-power watch. Poor fixes may trigger a new high-accuracy window after five minutes. These are browser options, and device behavior requires physical validation. Location history is not retained.

Production-build demo screenshots show [mobile 2D](screenshots/phase-5b/map-2d-390.png), [mobile 2.5D](screenshots/phase-5b/map-25d-390.png), [desktop 2D](screenshots/phase-5b/map-2d-1440.png) and [desktop 2.5D](screenshots/phase-5b/map-25d-1440.png). The displayed treasure and location are fictional demo data.

## Image reliability

Uploads use a per-image request ID, bounded exponential backoff with jitter, progress and cancellation. Three attempts are allowed for network errors and selected transient responses. Validation and quota failures are not retried. A server-side reservation binds the request to its owner, bucket and input digest. Replays return the same completed image ID, conflicting content is rejected, and concurrent reservations cannot consume a second upload quota. An interrupted reservation can require cleanup before a fresh attempt. Trusted image decoding, metadata removal, private storage and the existing limits remain in place.

The hosted development test exercised upload, replay, conflicting content, authorization, claims and cleanup with fictional records. Transient retry behavior is covered by deterministic unit tests. These tests do not establish that the upstream cause of intermittent HTTP 503 responses has been eliminated. Monitor future failures using status and request identifiers without logging tokens or image content.

The two new migrations and the updated existing image-service function were applied to the approved development project after explicit approval for the function update. No website was deployed. Applied migrations were not rewritten.

## Verification and remaining risks

TypeScript, ESLint, the production build, unit tests, browser tests and the production PWA test passed. The hosted security suite passed using isolated fictional fixtures, which were cleaned up. Browser coverage includes 360, 390, 768 and 1440 px layouts, map switching and fallback, location permission outcomes, demo discovery and publication. The PWA test checks an offline shell and cache exclusions. See [performance results](PERFORMANCE_REPORT.md) and [PWA and maintenance](PWA_AND_MAINTENANCE.md).

Physical Android and iOS installation, battery use, real-world GPS precision and actual campus boundaries still require field testing. The campus boundary remains unapproved and real campus publication remains blocked. Software-rendered browser measurements do not establish real-device performance.
