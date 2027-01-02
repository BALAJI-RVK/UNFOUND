# Phase 6A hosted verification

## Status

The approved [beta hostname](https://unfound-beta.pages.dev) serves the live application over HTTPS and connects to the designated Supabase development project. Hosted integration checks passed with the limitations below. The website is publicly reachable. No identity gate has been configured.

## Configuration applied

- Verified the linked project reference and deployed the reviewed `access-gateway`, `onboarding` and `image-service` updates. Their active versions were 4, 4 and 8 respectively. JWT verification remains enabled for `image-service` and disabled at the gateway for the two functions with their own authorization checks.
- Set the exact beta origin and the existing localhost origins in `UNFOUND_ALLOWED_ORIGINS`. Preflights returned 204 with the matching origin for allowed hosts and 403 without an allow-origin header for unrelated and lookalike hosts.
- Set the Auth Site URL to the beta origin and added the exact `/auth/callback` URL alongside existing localhost callbacks. A subsequent scoped configuration diff showed no declared changes. Public signup and anonymous signup remained disabled and were tested.
- Applied migration `20270102000300_isolate_test_campuses.sql`. Temporary campuses are visible only to their verified members, cannot be joined through the public membership request, and must remain provisional with placement disabled. All 23 migration versions matched the repository.
- Added noindex response headers and corrected the PWA shell to cache the canonical `/` response. Cloudflare redirects `/index.html`, which initially caused offline reloads to fail.

## Hosted evidence

| Check | Result |
| --- | --- |
| HTTPS, frontend, CSP and privacy headers | Passed on the canonical hostname |
| Registration-free entry and GPS permission | Passed with granted and denied browser permissions; simulated position returned uncertain eligibility for the provisional campus |
| 2D and 2.5D controls | Passed at 390 and 1440 px |
| SPA deep links and refresh | Passed for Explore, authentication and a treasure route |
| PWA manifest, worker and offline reload | Passed after the canonical-shell fix |
| Browser console and network | No unexpected errors in the final public test; intentional offline cancellations excluded |
| Creator request and administrator approval | Passed with fictional accounts on the hosted site |
| Manual activation, sign-in, restoration and sign-out | Passed with the fictional creator and administrator |
| Recovery and suspension | Passed, including rejection of the old refresh session and loss of campus access |
| Image service | Valid upload and authorized retrieval passed; invalid input and unauthenticated access rejected, metadata stripped |
| Privileges and isolation | Outsider cannot list or join the test campus, creator cannot access admin functions or publish, last-admin self-suspension denied |
| Guest rate limit | Transactional test reached the network limit and returned `limited`; all counters were rolled back |
| Cleanup and policy | Zero remaining test campuses, users or requests; one verified real administrator; real boundary provisional and placement approval false |

The hosted test uses a provisional fictional campus and moves only its random fictional access request from the default queue. It never approves real geography or creates a real treasure. The older Phase 5A.3 hosted suite is blocked on this project because it creates approved fictional geography. Its full claim and concurrency checks passed in Phase 5C before the beta opened. Repeat those checks only in a separately approved isolated environment.

The actual administrator's credentials were never requested or used. The hosted administrator flow was verified with a temporary authorized test administrator. No real email delivery was attempted; invitations and recovery use manually shared links.

## Local regression and deployment verification

TypeScript, ESLint, production build, unit tests, PWA tests, image tests, Edge type checks and hosted tests were run. The public browser test runs with synthetic geolocation and no fabricated KL boundary. The GitHub Cloudflare Pages check for the fix commit reported success, and the canonical hostname returned the new noindex header and canonical worker. Pages now publishes the public commit ID in `/release.json` so the final revision can be checked directly on the canonical hostname.

The final runs passed 29 application unit tests, 5 GPS tests, 4 production browser tests, 21 browser regressions, 2 PWA tests and 3 image tests. The first hosted image check failed an assertion; the repeat passed with bounded retries for transient upload failures. Initial software-rendered map checks exceeded their five-second assertion timeout. The test timeouts were increased and the complete browser suites passed on repeat.

## Remaining gates

- The live campus is provisional. Positive real-campus eligibility, real claims and publishing cannot be verified until the owner and institution approve the necessary geography and policy. Keep publishing blocked.
- The guest proximity signal is spoofable. A controlled beta should use an owner-approved identity-based access gate before invitations. Noindex and CORS provide no access control. Cloudflare Access setup requires owner configuration and PWA testing.
- Complete the physical-device checklist, including real GPS accuracy, installation, battery and two-device discovery. Browser emulation cannot establish surveyed accuracy.
- Verify administrator sign-in with the owner's actual account on the hosted site. The account was preserved throughout.
