# Development roadmap

All phases require approval of the architecture and relevant design decisions. No application work has started.

| Phase | Dependencies | Exit criteria |
|---|---|---|
| 0. Validate scope | University contacts and architecture review | Confirm eligibility, campus permissions, approved areas, moderation ownership and retention policy. Record unresolved risks. |
| 1. Design | Approved product scope | Google Stitch designs cover mobile and desktop, map and list, creation, claims, moderation and error states. Review accessibility and obtain design approval. |
| 2. Foundation | Architecture and design approval | Set up approved stack, migrations and test tooling. Verify reproducible build, auth flow and denial of unverified access in a test environment. |
| 3. Maps and creation | Approved boundary and buildings | Validate GeoJSON and server spatial checks. Create outdoor and indoor records, enforce three active placements and validate uploads. Run device location trials before locking radii. |
| 4. Discovery | Secure placement and claim design | Verify code rejection, concurrent claim uniqueness, optional confirmation and private history. Confirm public responses omit private coordinates and anonymous creator identity. |
| 5. Moderation and PWA | Core flows | Verify reports, administrator permissions and audit trail. Test installability on supported browsers, offline messaging and safe cache behavior. |
| 6. Pilot | Campus approval and security review | Pass mobile Playwright, accessibility, RLS and upload tests. Review real device accuracy, performance and quota usage. Resolve critical issues before inviting students. |

Use Vitest for logic, Playwright for browser flows and database tests for policies and races. Maintain reviewed visual baselines after Stitch approval. Define browser support and measurable performance budgets during design review. Record evidence at each gate and obtain approval for changes to the proposed stack.
