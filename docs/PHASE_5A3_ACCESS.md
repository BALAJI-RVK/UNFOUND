# Phase 5A.3 access model

## Decision and scope

The development project retains disabled public and anonymous Auth signup. Supabase Auth continues to manage permanent passwords and sessions. A separate Edge Function and service-only database operations authorize short-lived guest capabilities. No guest is a Supabase Auth user or receives a database role.

Migrations 014–020 add guest access, manual invitations, renewal safeguards, invitation auditing and shared-network limits. The real campus remains provisional. A guest cannot enter or publish against an unapproved boundary, and real publishing remains blocked until the boundary and placement policy are approved. Fictional campuses are used for verification only.

## Guest protocol

The browser requests a single high-accuracy location fix after an explicit action. PostGIS validates coordinate ranges, a 30-second freshness window and reported accuracy. A buffered uncertainty region must be fully covered by an approved campus polygon. A non-intersecting region is outside; boundary overlap, stale or inaccurate fixes and provisional boundaries are uncertain. Browser GPS is spoofable and does not verify student identity.

The gateway generates a 256-bit random token, stores only its SHA-256 hash and binds it to a browser-generated P-256 public key. Each operation signs the action, timestamp, random nonce and hash of the exact JSON body. The private key is non-extractable and stays in memory. The database rejects reused nonces and expired tokens. Renewal requires a fresh fix and a signature from the previous session, rotates the token and retains the same guest identity. Sessions last 15 minutes with a two-hour maximum identity lifetime. Reloading the page loses the key and token, along with the local history.

Only list, detail, permitted treasure image, code claim, report and close operations are available. Database functions check current campus approval and session expiry on each call. The gateway returns public projections and 60-second signed image URLs. Guest uploads, publishing, administration and direct table access are unavailable. A stolen token alone cannot sign requests. A compromised browser or script running in the origin can still act as the guest.

Rate windows bound gateway traffic, session creation, claims and reports at several scopes. The shared-network claim and report allowance is 300 per hour, with independent guest and treasure limits. Forwarded network addresses are a best-effort signal, hashed with a server secret. Global and per-treasure caps remain independent of browser identity. GPS spoofing, network address rotation and denial of service remain possible. Review gateway protections and limits before a wider pilot.

Run `select public.prune_guest_access();` as a trusted operator periodically. It removes expired sessions, their nonces, old rate windows and unreferenced identities. Claims and reports keep their identity references. No location readings are stored.

## Claims and moderation

Claims and reports require exactly one permanent-user or guest identity. Existing permanent records remain unchanged. Both claim paths lock the treasure and share the existing unique live-claim index. A new guest session cannot claim an already reserved or claimed treasure. Creator confirmation still uses the existing authorized review flow.

## Manual creator invitations and recovery

An administrator manually verifies an applicant, then issues a private, 30-minute, single-use link. Only a hash is stored. The link carries its token in the URL fragment, which the activation screen removes from the address bar. The administrator can revoke or regenerate an unused link. The gateway consumes the token before creating the account through Supabase Auth Admin. No provider-generated invite or recovery link is issued and no email is sent.

The Auth Admin API sets the email-confirmed flag to permit password login. This is an administrative assertion, not proof of mailbox ownership. The private creator attestation records the approving administrator and invitation. Membership is granted only after the server verifies the Auth identity and invitation metadata. Existing accounts are not adopted by matching email. Interrupted creation can leave an unprivileged Auth account or a redeeming record and requires trusted operator reconciliation before reissue.

Recovery links require a separate administrator identity check and cannot target administrators. The supported Auth Admin password update revokes refresh sessions. Previously issued access JWTs can remain usable until expiry; live authorization still checks membership. Treat recovery links as confidential bearer credentials. Review the invitation list for status and revoke outstanding links when appropriate.

The private onboarding audit records issuance, revocation, redemption start, success and failure without tokens or passwords. The issuer must still be an authorized administrator at redemption and finalization. The existing audit pruning policy retains events for 180 days.

The previous email invitation trigger and legacy administrator membership-write path are disabled. The onboarding Edge Function accepts requests and rejects the old email invitation route. Existing administrator and creator memberships are preserved. The legacy callback remains for outstanding Auth links, which cannot independently grant new membership after the trigger is removed.

## Verification

Run `./supabase/tests/verify_phase5a3.ps1` with the approved CLI session. The test creates and removes fictional identities and campuses, exercises real hosted permissions and a local Playwright journey, and never prints credentials or tokens. The browser uses simulated geolocation. Hosted tests do not approve the real campus or verify physical GPS accuracy.

Verification covers disabled public and anonymous signup, denied legacy invitation access, signed guest requests, replay and renewal races, campus isolation, concurrent claims, creator confirmation, private image delivery and metadata removal, manual invitation revocation and expiry, recovery, suspension and cleanup. The existing Phase 4A–4C SQL checks, unit tests, image tests, Playwright suite, lint and production build were also run. The hosted image endpoint intermittently returned HTTP 503 during testing. The harness retries transient gateway failures and cleans up reservations belonging to its fictional users. Review runtime monitoring before a pilot.

For creator activation, an administrator opens Profile → Moderation queue → Student access, verifies the requester's identity independently, then creates and privately shares the activation link. The creator opens it, sets a password and signs in with the supplied identifier. The same panel can revoke or regenerate links and issue recovery links for non-administrators. Links are confidential and expire after 30 minutes.

Review [Supabase Auth administration](https://supabase.com/docs/guides/auth/users) and [session revocation](https://supabase.com/docs/guides/auth/signout) for the underlying Auth behavior. Review retention, rate limits, browser compromise and manual identity verification procedures before a pilot.
