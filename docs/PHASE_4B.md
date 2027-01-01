# Phase 4B authentication and secure services

## Status

The designated Supabase development project `zlscqmpfmkfrfjwqifsb` hosts migrations 006 and 007 and the `image-service` Edge Function. Supabase labels the project `production`. The React application remains in demo mode. The real service adapters are available for a separately approved integration. No public website, paid resource, or real campus approval was created.

## Authentication

Public signup is disabled on the hosted project. Email sign-in remains enabled, email confirmations are required, and recent authentication is required for password changes. The only added redirect URLs are the exact local callbacks `http://localhost:5173/auth/callback` and `http://127.0.0.1:5173/auth/callback`. The project site URL was left unchanged.

The typed adapter in `src/services/backend/` provides password login, logout, session restoration, auth-state subscription, recovery, and explicit callback handling for PKCE, token-hash invitations/recovery and legacy token fragments. It clears callback parameters from browser history before exchanging them. Use the current browser origin as the expected origin. The Supabase client persists sessions using the SDK and is created only when explicitly configured. Do not log callback URLs, sessions, passwords or discovery codes.

An operator can invite an approved email using the server-only command below. It sends a real invitation, so review the address and use a trusted environment. Supply `SUPABASE_SECRET_KEY` and `UNFOUND_INVITE_EMAIL` through a secure environment mechanism. Never place the secret in a `VITE_` variable.

```powershell
node scripts/invite-student.mjs --send
```

Invitations do not grant campus membership. Users request membership and a campus administrator reviews it through the existing RPCs. The first administrator must be bootstrapped by an authorized database operator. Roles are never read from editable user metadata. No KL University email domain is assumed.

Actual email delivery and redirect landing pages still require a configured mail provider and the future frontend callback screen. Hosted tests used Auth Admin generated links and verified tokens without sending emails.

## Backend adapters

`src/lib/database.types.ts` is generated from the hosted public schema. The service factory covers Auth, profiles, memberships, listings, publication, claims, history, management, reporting, moderation and images. RPCs retain authorization and transaction ownership. The factory is not mounted in the demo UI. Regenerate types after reviewed migrations with `npx supabase gen types typescript --remote=zlscqmpfmkfrfjwqifsb --schema public`, capturing only the TypeScript output.

## Trusted images

The Edge Function authenticates the user with Supabase Auth. It limits the request body to 200,000 bytes, accepts JPEG and WebP content only, checks dimensions before decoding, and re-encodes through pinned `@imagemagick/magick-wasm` 0.0.47. The decoder has 1,280-pixel dimension, 1,638,400-pixel, memory, disk and profile limits. Metadata is stripped. WebP is preferred and JPEG is used if the WebP encoder fails. Outputs above the bucket limit are rejected.

| Image | Maximum stored size |
|---|---:|
| Treasure | 150,000 bytes |
| Discovery proof | 150,000 bytes |
| Avatar | 30,000 bytes |

All buckets are private. A service-only RPC authorizes a 60-second signed URL. Owners can access their own images. Verified campus members can access a visible treasure's attached photo. Proofs are limited to the owner, the treasure creator and authorized campus administrators. Avatars are owner-only in this phase. Browser roles cannot finalize uploads or read Storage directly.

Database reservations enforce 10 upload attempts per user per hour, a conservative 10,000,000-byte per-user quota and a 500,000,000-byte global quota. Reservations count at the maximum bucket size, including cleanup records. A transaction lock prevents concurrent requests from exceeding the global cap. These are application limits, not a guarantee against all provider costs.

Failed uploads retain a cleanup record if Storage deletion fails. Reservations expire after 15 minutes. Unreferenced ready assets become cleanup candidates after 24 hours. Metadata is removed under foreign-key protection before Storage deletion, and cleanup is retried until complete. Referenced images are retained. Run the following periodically in a trusted operator environment with the secret supplied securely.

```powershell
node scripts/cleanup-images.mjs --execute
```

No scheduler or paid service was provisioned. A production retention policy, scheduled cleanup, rate-window pruning, network-level abuse protection, monitoring and incident procedures remain necessary.

## Runtime choice

Supabase documents WebAssembly image processing for Edge Functions. Native `sharp` is unsuitable for this runtime. The hosted function successfully processed a synthetic 1,024 × 1,024 JPEG and a GPS-tagged test image. This does not establish worst-case performance for complex photographs or sustained traffic. Supabase documents a 256 MB memory limit and a 2-second CPU limit per worker. Monitor resource-limit failures and measure realistic device images before a pilot. No paid image transformation service is used.

Official references include [Edge image manipulation](https://supabase.com/docs/guides/functions/examples/image-manipulation), [Edge limits](https://supabase.com/docs/guides/functions/limits), [Auth invitations](https://supabase.com/docs/guides/auth/users), [password recovery](https://supabase.com/docs/reference/javascript/auth-resetpasswordforemail), [function authorization](https://supabase.com/docs/guides/functions/auth-headers) and [configuration as code](https://supabase.com/docs/guides/local-development/config-as-code). Context7 was unavailable in this session.

## Verification

- Hosted Auth checks passed for blocked public signup, generated invitations, login, logout, restored and verified sessions, and password recovery.
- Hosted authorization checks passed for pending and cross-campus access, administrator escalation, approved membership review, unapproved publication, private image access, invalid images and oversized dimensions.
- Hosted image tests passed for metadata removal, treasure/proof/avatar access, direct Storage denial, upload rate limiting and a 1,024-pixel synthetic image.
- Rollback SQL passed for private function grants, RLS, per-user and global quotas. Phase 4A authorization, PostGIS and concurrent-claim regressions passed.
- TypeScript, ESLint, production build, 16 Node unit tests, 3 image tests and 7 Playwright tests passed. The existing MapLibre chunk-size warning remains.
- Earlier runs exposed a malformed JPEG fixture, intermittent timeouts sending large HTTP bodies and a quota-test fixture error. The fixture and test harness were corrected. Byte-limit rejection was observed in one hosted run and is covered by local tests; the repeatable hosted test uses oversized dimensions. The synthetic 1,024-pixel test passed.
- Final inventory found no test users, uploads, assets or Storage objects. The real campus remains provisional with no approved areas.

Run the following only against the approved development project after reviewing the scripts. The hosted suite creates and removes fictional accounts and records. An interrupted run may require operator reconciliation.

```powershell
npm test
npm run test:images
npm run lint
npm run build
npm run test:browser
./supabase/tests/verify_phase4b.ps1
npx supabase db query --remote=zlscqmpfmkfrfjwqifsb --file supabase/tests/phase4b.sql --yes
npx supabase db query --remote=zlscqmpfmkfrfjwqifsb --read-only --file supabase/tests/phase4b_inventory.sql
```

Do not push the entire local CLI config to the hosted project. Preview targeted configuration changes and verify the target and declared diff. Existing applied migrations remain immutable.
