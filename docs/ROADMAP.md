# Development roadmap

Phase 5A.3 uses a restricted guest gateway and manually delivered creator invitations while Auth signup remains disabled. See [the access design and verification](PHASE_5A3_ACCESS.md). Campus approval and field testing remain pending.

The architecture and Stitch design are approved. The frontend supports live development services and an in-memory demo. Campus boundary approval remains pending.

## Progress

- [Phase 7A](PHASE_7A.md) separates indoor publication from directory completeness and clarifies outdoor validation. Physical acceptance and institutional review remain open. Follow the [product principles](PRD.md) and prioritize student observations before extending the map.

- Phase 4A deployed five migrations to the designated development project. Hosted RLS, authorization, PostGIS and concurrent-claim checks passed. See [verification results](PHASE_4A_VERIFICATION.md).
- Phase 4B deployed closed-registration Auth configuration, image processing and quota migrations. Typed service adapters and hosted security tests are ready for a separately approved frontend integration. See [Phase 4B](PHASE_4B.md).

- Frontend foundation and interactive demo routes are complete.
- Explore, creation, discovery, archive, profile, demo accounts and moderation share a local service interface.
- Automated service and geospatial tests cover validation, claims, ownership and moderation. Browser checks cover the two core journeys and responsive layouts.
- Phase 3 adds MapLibre, a local OSM extract, opt-in device location, meter-based search zones and provisional boundary checks.
- Geographic unit and Playwright tests cover boundary behavior, map interaction, location fallbacks and responsive layouts. Field GPS tests and campus access review remain pending.
- Phase 4C connects live authentication, campus access, discovery, creation, claims, archives, profiles and moderation while retaining demo mode. See [Phase 4C](PHASE_4C.md).
- Phase 5A.1 audits the current interface and proposes Gallery Discovery refinements. See the [audit](UI_UX_AUDIT.md) and [refinement plan](DESIGN_REFINEMENT_PLAN.md). Visual implementation awaits approval.
- Phase 5A.2 adds administrator bootstrap and student access requests. See [onboarding](PHASE_5A2.md) for activation, verification and email delivery limitations.
- Scheduled cleanup operations, production deployment and campus approval remain pending.

UNFOUND has no AI-powered product features. Codex and Google Stitch are development tools.

## Delivery phases

| Phase | Dependencies | Exit criteria |
|---|---|---|
| 0. Validate scope | University contacts and architecture review | Confirm eligibility, campus permissions, approved areas, moderation ownership and retention policy. Record unresolved risks. |
| 1. Design | Approved product scope | Google Stitch designs cover mobile and desktop, map and list, creation, claims, moderation and error states. Review accessibility and obtain design approval. |
| 2. Foundation | Architecture and design approval | Set up approved stack, migrations and test tooling. Verify reproducible build, auth flow and denial of unverified access in a test environment. |
| 3. Maps and creation | Approved boundary and placement policy | PostGIS checks, trusted uploads and active limits are implemented. Obtain institutional approval and run field trials before launch. Directory coverage improves independently. |
| 4. Discovery | Secure placement and claim design | Verify code rejection, concurrent claim uniqueness, optional confirmation and private history. Confirm public responses omit private coordinates and anonymous creator identity. |
| 5. Moderation and PWA | Core flows | Verify reports, administrator permissions and audit trail. Test installability on supported browsers, offline messaging and safe cache behavior. |
| 6. Pilot | Campus approval and security review | Pass mobile Playwright, accessibility, RLS and upload tests. Review real device accuracy, performance and quota usage. Resolve critical issues before inviting students. |

Use the existing Node test runner for current logic, Playwright for browser flows and database tests for policies and races when the backend is introduced. Maintain reviewed visual baselines after Stitch approval. Define browser support and measurable performance budgets during design review. Record evidence at each gate and obtain approval for changes to the proposed stack.
