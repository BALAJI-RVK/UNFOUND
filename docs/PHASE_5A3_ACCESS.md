# Phase 5A.3 access design and configuration gate

## Status

Implementation is stopped at the requested configuration gate. The approved development project's hosted Auth settings report `disable_signup=true` and `external.anonymous_users=false`. A read-only remote configuration pull also reported `auth.enable_signup=false`. No hosted settings, accounts, migrations, functions or application code were changed in this phase.

Supabase Auth's anonymous signup handler checks the global `DisableSignup` setting before creating an anonymous user. Enabling the anonymous provider alone cannot make `signInAnonymously()` work here. Enabling global signup would change the existing closed-registration boundary. The request explicitly requires stopping when these settings conflict, so no signup setting was relaxed.

## Safest immediate alternative

Keep the current closed Auth configuration, existing administrator and approved-account flows intact. Registration-free claims and campus-gated browsing remain unavailable in live mode. Demo mode remains available for interface review. Do not use shared credentials, synthetic accounts or a service-role key in the browser.

Before proceeding, approve a reviewed Auth configuration or a different supported identity solution that preserves the prohibition on public permanent signup. Any proposal to enable global signup needs a separately verified server-side control that rejects all public permanent-account creation paths while allowing trusted administrator provisioning. Verify the actual hook and provider behavior against the hosted version in isolation, including email/phone and any enabled OAuth providers. Do not rely on UI controls or the PostgreSQL `authenticated` role. If that separation cannot be enforced, retain closed signup and revisit the architecture.

## Authorization review

The read-only hosted inventory found 23 application tables with RLS enabled, 50 functions, and eight policies including the restrictive Storage policy. No security-definer function lacked a configured search path in that inventory. The only function executable by the unauthenticated `anon` role was the platform's `public.rls_auto_enable` event-trigger helper. These checks establish inventory and grants, not a new runtime authorization test.

| Area | Impact before enabling guests |
| --- | --- |
| `universities`, `campuses`, `buildings`, `building_floors` | Existing reads use membership checks. The real boundary and placement policy remain provisional. Add a separate, expiring server-side proximity entitlement before allowing guest reads. |
| `profiles`, `memberships` | Self-read and profile edits currently use identity alone. The Auth insert trigger creates profiles for new users. Restrict guest writes and avoid unnecessary profile rows. Legacy membership requests and administrator review need explicit permanent-account checks. |
| `treasures`, `treasure_clues`, `claims`, `reports` | Access is through projections and RPCs. Review every legacy and paginated read, history, claim, report and mutation path. Guests need bounded claim/report access only; publication, edits, confirmation and moderation require approved permanent creators or administrators. Preserve claim locks and uniqueness. |
| Private roles, areas, placements, codes, assets and publication requests | Keep direct access revoked. Separate public zones from private points and code verifiers. Recheck creator eligibility for both publication RPCs and retries. |
| Private rate windows, image uploads and moderation actions | Guest identities can be churned. Per-user counters alone do not bound abuse. Add independent gateway/global controls and cleanup. Restrict upload reservations, including avatars, and profile avatar updates to authorized permanent accounts. |
| Private access requests, student registry, onboarding windows and audit | Existing administrator RPCs expose applicant data only to campus administrators. Preserve that boundary. Replace email-delivery approval and the email-confirmation activation trigger with explicit, audited redemption. Review legacy `admin_set_membership` and all activation paths for bypasses. |
| Storage and `image-service` | Browser access to the three private buckets is denied by a restrictive policy. The trusted handler validates a user token, but a guest would also be a user. Enforce account class, current campus entitlement and ownership for each upload/read path, including service-role projections. Signed URLs remain usable until expiry. |
| `onboarding` Edge Function | The public request route accepts application fields and the invitation route uses an administrator-checked RPC followed by email invitation. Replace the latter only after a reviewed manual redemption design; keep credentials on the server. |

Supabase anonymous users assume the `authenticated` PostgreSQL role. Future policies must explicitly distinguish the JWT `is_anonymous` claim and check current server records. Existing `is_member` requires a verified membership and confirmed Auth email, so it cannot by itself authorize a registration-free explorer. Any manually verified creator status must be distinct from email ownership.

## Design to validate after approval

Use fresh, bounded browser location readings and validate coordinate ranges, timestamp age and accuracy on the server. PostGIS should classify the entire uncertainty region against an approved boundary. Return inside, outside or uncertain, and issue a short-lived campus entitlement only when the policy allows it. Do not store continuous coordinates. GPS is spoofable and is not student identity. Administrators retain independent authorization. No real KL University boundary is approved by this proposal.

For manual creator invitations, evaluate application-specific high-entropy one-use tokens stored only as hashes. Keep redemption, expiry, revocation and audit state private. A trusted redemption endpoint must recheck the token and its current state under a lock before granting membership, with a fail-closed recovery plan for a partial Auth API failure. Prefer supported Auth administration to set the password and create or update the identity, with no custom password hashing. If Auth requires administrative email confirmation, record it as an administrative assertion and never represent it as proof of mailbox ownership. Share the token privately, avoid logs and query-string referrers, and remove it from browser history after use.

An outstanding provider-generated link may still authenticate after an application invitation is revoked. Deleting an application token alone cannot revoke that provider link. Do not issue provider links for the new flow unless provider-side invalidation is demonstrated. Review existing outstanding invitations and disable the legacy auto-activation path through new migrations before enabling manual redemption. Recovery must require a fresh manual identity check, audit the operator action and test session invalidation. Existing access tokens can remain valid until expiry, so authorization must recheck live server state.

Guest session creation needs layered abuse limits, expiration and a cleanup policy that preserves claims and other referenced records. Test account churn, cross-campus access, GPS uncertainty, stale readings, replay, concurrent redemption and claims, and revocation using isolated fictional campuses. Do not delete referenced identities or the existing administrator.

## Verification and limits

- Read the existing migrations, Edge Functions, frontend services and security documentation. Queried hosted table, function-grant and policy metadata read-only.
- Confirmed hosted Auth flags through the project configuration and Auth settings endpoint. No anonymous signup attempt or configuration change was made.
- Reviewed [Supabase anonymous access control](https://supabase.com/docs/guides/auth/auth-anonymous) and the [Auth anonymous signup handler](https://github.com/supabase/auth/blob/master/internal/api/anonymous.go). Supabase also documents [anonymous abuse controls](https://supabase.com/docs/guides/auth/auth-anonymous#security-and-abuse-prevention).
- No new guest, invitation, recovery or proximity flow was implemented or runtime-tested. Full policy and end-to-end verification remains a prerequisite after the configuration decision.
- The unchanged local application passed ESLint, unit tests, TypeScript and production build, and 10 Playwright tests using one worker. These are baseline checks only. Hosted regression tests were not rerun because they create temporary accounts and the configuration gate stopped implementation.
