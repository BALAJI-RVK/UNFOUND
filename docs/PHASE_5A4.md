# Phase 5A.4 · Campus cartography and GPS

## Scope and decisions

The map remains MapLibre GL JS with local OSM GeoJSON. The refresh preserves source names, refs, height tags, selected nodes and building multipolygons. It does not approve the campus boundary or change the guest, creator or administrator authorization model. No paid service, cloud resource or public deployment was added.

The three development-only previews share the same data and camera. The standard production view remains flat 2D. [Style comparison](MAP_STYLE_COMPARISON.md) recommends Editorial Cartography for owner review. The owner still needs to select a final style. [Campus map audit](CAMPUS_MAP_AUDIT.md) records the feature counts, source gaps and verification process.

## Location behavior

- Live Explore checks permission on entry. A granted permission starts a high-accuracy watch and a prompt is requested once when appropriate. Browsers requiring a gesture offer Enable location. Demo mode remains simulated by default.
- The latest device fix and reported accuracy are displayed separately from the treasure search zone. Location errors leave the public map and list available. Protected guest data still requires the server-issued, campus-scoped session.
- Guest eligibility uses the existing trusted gateway and PostGIS. Significant movement or poor accuracy triggers a recheck after a minimum of 60 seconds; continuing fixes also trigger a periodic recheck after five minutes. An ineligible guest can be checked again after movement of at least 25 m or five minutes, subject to the same minimum interval. Losing location clears local guest access and attempts to close the session. A failed close remains bounded by server expiration.
- Watches stop on route changes and when the page is hidden. There is no application location history. Location is sent to the trusted gateway for eligibility; browser or OS location providers may use their own services. Camera centering occurs on selection or explicit action, not on every GPS update.
- Outdoor defaults remain 30 m, with 25–50 m suggested and 5–100 m adjustable. Server validation retains the same range. A warning appears when reported uncertainty exceeds the search radius. Indoor hunts retain building, floor and clue selection.

GPS can be spoofed and cannot establish identity, discovery, floor or room. Device-reported accuracy is an estimate. Additional phone field tests and surveyed references are needed before locking thresholds.

## Interface refinements

Mobile selected zones now have a visible details action. Map/list navigation stays available at desktop and mobile widths. The publication review shows clues, difficulty, anonymity, expiry and placement guidance. Archive uses an editorial image grid. Moderation removal has a confirmation and actions give status feedback. The existing Space Grotesk and Inter typography and design tokens remain in use.

## Verification

- TypeScript and the production build passed. Vite reports a large MapLibre chunk and existing Zod annotation warnings.
- ESLint and unit tests cover geographic calculations, OSM conversion and provenance, snapshot minimization, style selection, access models and the standalone GPS lab.
- Playwright passed the existing 15 tests and three additional style-preview tests. The run covered 360, 390, 768 and 1440 px, map selection, pan/zoom, demo publishing and discovery, permission denial, timeout, unavailable location and automatic guest eligibility transitions. GPS responses were browser-simulated.
- The hosted Phase 5A.3 regression suite passed against isolated fictional fixtures and removed them afterward. It covered guest authorization, claims, manual creator invitations and administrator restrictions. No real campus boundary was approved.
- Six actual Chromium screenshots are in [map-refinement](screenshots/map-refinement/). [Performance measurements](screenshots/map-refinement/performance-comparison.json) compare the previous revision and current map using local software rendering. Labels increased idle time in this environment. This is not a physical phone benchmark.

Run `npm run lint`, `npm run build`, `npm test` and `npm run test:browser` for local checks. The hosted suite is `./supabase/tests/verify_phase5a3.ps1` on Windows with the approved linked project and authorized CLI access. It creates and cleans up isolated test data.

## Outstanding work

The owner should identify missing blocks and verify paths, entrances, access restrictions and other landmarks using independently licensed evidence or a campus survey. OSM currently has no building parts or pedestrian-class ways in the query. Indoor plans and approved safe placement areas remain unavailable. No invented geometry was added.

Test Android and iOS devices in open ground, gardens, near buildings and indoors. Check permission prompts, battery consumption, touch navigation and map responsiveness on low-end hardware. Select a final map style after reviewing the previews. Campus boundary and publishing approval remain separate decisions.
