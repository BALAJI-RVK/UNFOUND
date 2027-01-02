# Phase 5C release readiness

## Recommendation

**CONDITIONAL GO** for a controlled HTTPS beta after the gates below. **NO-GO** for real KL campus publishing or unrestricted release. The campus boundary and placement policy remain provisional. No website or Edge Function was deployed during this review.

The production build was inspected locally with the proposed Pages headers. The live-mode browser check uses fictional responses and geolocation. Hosted authorization checks use isolated fictional accounts and campuses in the designated development project. Physical GPS, actual device installation and institutional approval remain outstanding.

## Findings

| Severity | Finding and disposition |
| --- | --- |
| Critical | No confirmed critical defect in the tested paths. This review is not a penetration test or a guarantee of security. |
| High | Hosted Edge Functions currently accept localhost origins only. The reviewed source now supports an exact HTTPS allowlist and rejects malformed configuration. Deploying those updates and setting the approved origin are mandatory before beta. The hosted versions remain unchanged. |
| High | KL boundary and safe placement areas lack institutional approval. Keep real publishing and eligibility blocked. An approved test environment is required for transactional beta testing. |
| High | A beta target and access policy have not been approved. The client and CSP pin the development project. Obtain explicit approval for that project or review a separate project configuration and migration plan. |
| Medium | GPS can be spoofed and indoor uncertainty can be high. Treat proximity as supporting evidence, test surveyed edges and use building/floor clues indoors. It cannot prove identity. |
| Medium | Desktop map idle time regressed in the sequential software-rendered benchmark. Interleaved samples did not establish a consistent cause. Profile real devices before tuning. See [performance report](PERFORMANCE_REPORT.md). |
| Medium | Manual invitations and recovery links are bearer credentials. Administrators must verify recipients independently and share links privately. Administrative email confirmation does not prove mailbox ownership. Require a documented incident and recovery process. |
| Medium | Operator maintenance and monitoring are manual. Run retention cleanup periodically, monitor image errors and quota usage, and establish an on-call owner before inviting students. |
| Low | MapLibre produces a large lazy chunk and Vite warns during build. Track real-network loading and avoid speculative redesign. Browser storage and service-worker support vary. |

## Functional evidence

The hosted regression suite checks guest eligibility, token proof and replay, expiry, private projections, cross-campus denial, rate limits, concurrent claims and creator confirmation. It checks manual invitation issuance, revocation, expiry, activation, sign-in, recovery, administrator authorization, suspension of an existing session and audit events. It removes its fictional fixtures. The test also exercises a registration-free browser claim against the hosted development backend.

The production-build browser suite checks the guest journey with simulated responses, 2D/2.5D controls at 360, 390, 768 and 1440 px, failed claims, report submission, explicit service-worker updates, missing WebGL and failed perspective loading. The regular browser suite covers map interactions, location permission outcomes and demo creation/discovery. PWA tests cover offline mutation denial and cache exclusions. Hosted creator and administrator operations are exercised primarily through their supported APIs. A full physical two-device walkthrough remains a field gate.

## Security review

- RLS and server-only RPCs remain authoritative. Private coordinates, code verifiers, guest identities and private storage are excluded from public projections. Guest operations require a signed, expiring capability with nonce replay checks.
- Claims use locked transactions and a unique live-claim constraint. Role grants are server controlled. Suspension is checked on protected operations, and last-administrator suspension is guarded by a transaction lock and count.
- Uploads are bounded and decoded on the trusted service, re-encoded without metadata, and subject to quota and rate controls. Signed image URLs expire. An interrupted upload can require cleanup. The new browser CSP was tested without allowing script evaluation; Zod runs in jitless mode.
- The service worker caches only a build-time public allowlist. It excludes authenticated, query-string and cross-origin API requests. The static CSP allows inline styles for layout and map positioning. Authorization remains server-side even with CORS enabled.
- Dependency audit found no reported npm advisories at review time. The repository and build pattern scan found no privileged credentials. Pattern scanning has limits and does not replace secret rotation or an organization-wide history scan. Review Supabase logs and platform settings through the owner account before launch.
- The read-only [release inventory](../supabase/tests/release_inventory.sql) found no missing RLS on application tables, no anonymous executable public application definers, no public definers without a fixed search path, and no browser SELECT grants on private tables. Authenticated schema usage supports the membership and admin policy helpers. The platform event trigger is excluded from the callable RPC checks. All three image buckets are private. The campus remains provisional with placement approval false.

## Results

| Check | Result |
| --- | --- |
| TypeScript, ESLint, production build and Node tests | Passed |
| Node 24.24.0 LTS build and unit tests | Passed |
| Production live-mode Playwright with local CSP | 4 passed |
| Browser regression suite | 21 passed |
| PWA and offline suite | 2 passed |
| Image validation and metadata tests | 3 passed |
| Edge Function Deno type checking | Passed |
| Hosted security regression | Passed, including request deduplication, approval, last-admin self-suspension denial and audit events |
| Hosted fixture cleanup | Zero matching test users and access requests remain |
| Remote migration history | All 22 versions match the repository |
| Dependency audit and secret pattern scan | No reported npm advisories or privileged patterns found |

The initial strict-CSP run detected a Zod evaluation probe. Jitless mode resolved it. The first Edge type check detected an image buffer type mismatch, which was corrected. A browser fallback test needed service workers blocked to inject a failed module request. Generated build output was excluded from linting. The final checks passed after these corrections.

## Desktop investigation

Five interleaved desktop pairs compared baseline `9169eaf` with the current working build using fresh Chromium processes and software rendering. Median map idle was 3.234 seconds for baseline and 3.296 seconds for current. Ranges were 2.589–4.481 and 2.887–3.864 seconds. No duplicate main-thread resource paths were observed. The [raw diagnostic](phase5c-desktop-diagnostic.json) excludes worker-only requests. These samples do not isolate a clear cause for the earlier sequential regression. No speculative map redesign or performance change was made.

## Verification commands

```powershell
npm run lint
npm test
npm run build
npm run test:release
npm run test:browser
npm run test:pwa
npm run test:images
npm run test:edge
npm run check:release-secrets
npm audit
./supabase/tests/verify_phase5a3.ps1
# Read-only metadata and cleanup inventory
npx supabase db query --remote=zlscqmpfmkfrfjwqifsb --file supabase/tests/release_inventory.sql --read-only
```

The hosted wrapper requires the approved CLI session and creates then removes fictional fixtures. It does not approve the real campus. The production check builds with a synthetic publishable key and intercepts backend requests. The hosted functions retain their existing configuration until an approved deployment.

## Owner gates

1. Approve the HTTPS hostname, controlled audience, access restriction, data retention and beta operator. Confirm whether the current development project may host beta data or authorize a separate project.
2. Approve deployment of the three existing Edge Function updates and exact origin configuration, Auth URL settings and the GitHub-to-Pages integration. Run post-deployment CORS and security checks before invitations.
3. Approve an isolated test campus and test participants for transactional testing. Obtain institutional approval and surveyed boundaries, permitted areas, indoor information and safety rules before any real KL publication.
4. Complete the [field checklist](CAMPUS_FIELD_TESTING.md), verify backup and rollback, and accept or resolve remaining risks. Review [deployment](DEPLOYMENT.md) before authorizing a release.
