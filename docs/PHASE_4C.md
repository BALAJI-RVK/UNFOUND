# Phase 4C frontend integration

## Scope

The React frontend supports live Supabase services and the existing in-memory demo. The designated development project is `zlscqmpfmkfrfjwqifsb`. Its real KL University boundary and placement policy remain provisional and unapproved. Publishing there is blocked by the database and the interface. No public deployment or paid resource was created.

## Local configuration

Run `npm ci` and `npm run dev` with a supported Node LTS release. Open `http://localhost:5173` or `http://127.0.0.1:5173`.

For live mode, set `VITE_SUPABASE_URL` to `https://zlscqmpfmkfrfjwqifsb.supabase.co` and `VITE_SUPABASE_PUBLISHABLE_KEY` to the project's publishable key in the ignored `.env.local`. Never use a secret or service-role key in a Vite variable. A configured URL or key selects live mode automatically. Set `VITE_APP_MODE=demo` to explicitly select the in-memory demo, or `VITE_APP_MODE=live` to require live configuration. A failed live request never switches to demo data.

The hosted image service currently allows the two local origins above on port 5173. Other origins require a separately reviewed configuration change. Auth invitations and recovery use `/auth/callback`. Actual email delivery has not been verified. Use the operator invitation procedure in [Phase 4B](PHASE_4B.md). A campus administrator must approve membership, and the first administrator requires operator provisioning.

## Implementation

- Live sessions use the Supabase SDK and restore after refresh. Protected navigation waits for membership and access checks. Pending users can request membership and administrators can review requests.
- TanStack Query caches server state in memory, scopes keys to the signed-in user and campus, and clears the cache when identity changes. Zod validates read projections and creation inputs. Mutation errors remain visible and operations do not fall back to demo state.
- Explore uses authorized public search zones on the existing local MapLibre extract. Device location remains opt-in and uncertainty is separate from a search radius. The extract covers the KL area and does not provide worldwide map coverage.
- Creation separates the public zone center from the private hiding point. The private point is sent only to the authorized publication RPC. Indoor locations use approved building and floor records. The server checks the placement policy and the full zone against approved areas.
- Uploads are compressed in the browser and validated, stripped of metadata and re-encoded by the trusted image service. Upload progress is shown. Treasure and proof images are limited to 150,000 bytes, avatars to 30,000 bytes and dimensions to 1,280 pixels. Access uses short-lived authorized URLs. Proof images are private.
- Discovery codes are shown once in transient UI memory. The database verifies claims atomically. Optional creator confirmation is supported. A retry-safe publication request prevents duplicate listings after a lost response and rotates the code on a retry.
- Archive and ownership lists load in pages of 50. Statistics are computed by the database. Moderation and membership reviews use server-authorized RPCs.

## Database changes

Migrations 008 through 011 were applied to the designated development project after dry runs.

| Migration | Purpose |
|---|---|
| 008 | Authorized campus access and public listing projections |
| 009 | Private publication request tracking and retry-safe code issuance |
| 010 | Paginated collections, campus-scoped detail and account statistics |
| 011 | Administrator review of reported listings after expiry or removal from discovery |

Previously applied migrations were left unchanged. Exact hiding coordinates, code verifiers and private proof identifiers are excluded from public listing projections.

## Verification

Verification uses fictional identities and a temporary fictional approved campus. Hosted fixtures are removed after the run. No real campus is approved.

- TypeScript, ESLint, production build, 20 Node tests and 3 image-processing tests passed. The build retains a MapLibre chunk-size warning.
- Ten Playwright demo tests passed, including map interaction, discovery, creation, keyboard dismissal and location fallbacks at 360, 390, 768 and 1,440 pixels.
- The hosted Phase 4C browser suite passed 55 assertions covering invitation and recovery callbacks, session restoration, membership restrictions, publication and retry, private images, claims, creator confirmation, archive, profile updates, moderation and interrupted requests.
- Hosted Phase 4B Auth and image checks, Phase 4A authorization and PostGIS SQL, Phase 4C projection SQL and the concurrent claim check passed.
- Migration history matched versions 001 through 011. The final inventory found zero fictional users, uploads, assets, Storage objects and approved areas. The real campus remained provisional.
- Earlier browser runs exposed test locator assumptions and reuse of the same password during recovery. The harness was corrected. A quota SQL check initially ran alongside active image fixtures and passed when repeated after cleanup.

Run the hosted checks only after reviewing their fixture and cleanup code. An interrupted run may require operator reconciliation.

```powershell
npm test
npm run test:images
npm run lint
npm run build
npm run test:browser
./supabase/tests/verify_phase4c.ps1
npx supabase db query --remote=zlscqmpfmkfrfjwqifsb --file supabase/tests/phase4c.sql --yes
```

Representative live screens use fictional content and approved sample artwork. See [mobile](screenshots/phase4c-mobile.png) and [desktop](screenshots/phase4c-desktop.png).

Official references include [Supabase redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls), [TanStack Query defaults](https://tanstack.com/query/latest/docs/framework/react/guides/important-defaults) and [Zod](https://zod.dev/).

## Remaining risks

- Email delivery, real-device GPS performance and campus placement approval still require validation.
- The active map currently loads the campus's active zones together. Measure rendering and request volume at pilot scale before expanding coverage.
- Image cleanup and rate-window pruning still require an operator process. No scheduler was provisioned.
- Browser screenshots use fictional test content and the approved sample artwork. They do not show real student information.
- The development-only image origin allowlist and callback configuration must be reviewed before any deployment.

## Verification results

Pending final verification.
