# Phase 5A.2 administrator access and student onboarding

## Scope

The designated development project uses invitation-only Auth. Public signup remains disabled. The KL University boundary and placement policy remain provisional, so real treasure publishing stays blocked. No public website or paid service was configured.

## Administrator activation

The initial administrator was looked up through Auth administration before an invitation was requested. A profile, verified campus membership and private campus role were provisioned for that identity. Access also requires a confirmed Auth email. The provider accepted the invitation request. Auth currently reports a confirmed email, a password and a sign-in timestamp. These signals do not establish who signed in or whether the invitation email was received.

1. Start the live development frontend from the repository root with the approved local Supabase configuration in `.env.local`.

   ```powershell
   $env:VITE_APP_MODE = 'live'
   node node_modules/vite/bin/vite.js --host localhost --port 5173 --strictPort
   ```

2. If you already set your password, go directly to step 4. Otherwise open the invitation email on this computer and follow its link while the server is running. Check that the link is from the expected Supabase project and lands on `http://localhost:5173/auth/callback`.
3. Set a strong password on the callback screen. If the link expired, request a fresh invitation through the trusted operator procedure below.
4. Sign in at `http://localhost:5173/auth` with the invited email and password. Open Profile, then Moderation queue, then Student access. The campus remains unable to publish.
5. Use Forgot password on the sign-in screen for recovery. The recovery message is subject to the same email delivery and redirect configuration.

The operator-only `scripts/bootstrap-admin.mjs` checks the linked project and looks up the account before provisioning. Supply `SUPABASE_SECRET_KEY` and `UNFOUND_BOOTSTRAP_EMAIL` through a secure server environment, then run `node scripts/bootstrap-admin.mjs --apply`. Existing accounts are not emailed again unless `--resend` is supplied. If mail fails, an operator on Windows may explicitly add `--clipboard-on-mail-failure` to generate a private activation link into the local clipboard. Paste it directly into the browser, then clear the clipboard. Never share or commit the link, password or secret. This fallback is not email delivery verification.

## Request and invitation workflow

The public Request access form collects a name, email and student ID. It sends no Auth signup request. The Edge Function validates the request size and calls a service-only database RPC. The response is generic for duplicates. An administrator verifies eligibility through an appropriate university process before approving or rejecting. No email domain is assumed.

The administrator panel lists requests and registered students, supports direct invitations with the same fields, and requires confirmation for rejection, suspension and listing removal. Approval acquires a short database lease. The trusted Edge Function calls Supabase Auth Admin to send the invitation and records whether the provider accepted it. An accepted status does not establish delivery. Failed or unconfirmed invitations can be retried after the 60-second cooldown. An existing confirmed account can be linked after approval without sending a new invitation. A suspended account cannot be automatically reactivated.

The Auth confirmation trigger links the approved request to the identity that owns the confirmed email. Membership and the private student registry are written atomically. The administrator role is held in the private `campus_roles` table and is never inferred from user metadata or an email address. Protected RPCs check current membership on each call. The frontend rechecks access every 15 seconds while active and clears protected query data when access is lost. Suspension blocks the same existing JWT on the server immediately. Administrators cannot suspend themselves, and suspension is serialized with a last-administrator check.

## Abuse controls and retention

- Request fields are validated on the server. Normalized email and student ID are unique per campus. Duplicate responses do not reveal whether an account or request exists.
- A keyed digest of the forwarded address supports a best-effort limit of 8 requests per hour. Email is limited to 3 per day and the service to 60 per hour. Forwarded addresses are not a guaranteed identity signal. The global limit remains effective if forwarding headers are spoofed. Review gateway abuse protection before a wider pilot.
- Invitation attempts are limited to 20 per administrator per hour, with a 60-second retry cooldown. Provider failures and uncertain delivery must be checked in the panel. No provider credentials enter the frontend.
- The private request queue is accessible only through campus-admin RPCs. The student registry retains the ID while membership is active and for 90 days after suspension. Rejected requests expire after 30 days, pending and linked requests after 90 days, and unlinked approved requests after 30 days without an attempt. Audit entries expire after 180 days and rate windows after two days.
- Run `select public.prune_onboarding();` from a trusted database operator session at least weekly. No scheduler was provisioned. Review retention and appeals with the university before a pilot.

## Verification

Migrations 012 and 013 were applied to the designated project after rollback preflight and dry runs. The `onboarding` Edge Function is deployed with gateway JWT verification disabled to support anonymous submissions. Its invitation path explicitly verifies the user token and calls a database RPC that checks campus-admin authorization. The service credential stays in the Edge environment. The development-only callback and CORS allowlist use the local 5173 origins.

Run `./supabase/tests/verify_phase5a2.ps1` from the repository root with the approved CLI session. It creates isolated fictional identities and campuses, exercises the live browser and server, and removes the fixtures. It may attempt an invitation to a reserved fictional address. It does not verify email receipt. The Phase 4A, 4B and 4C SQL checks run in rollback transactions. Their fixtures now use confirmed fictional emails to reflect the stricter membership check.

The fictional invitation attempt failed at the provider. A generated Auth link was used to verify activation and subsequent sign-in without claiming email delivery. The initial administrator invitation was accepted by the provider, with receipt unverified. Check the recipient inbox and spam folder to confirm actual delivery. Hosted test identities and records are removed after the test.

The hosted onboarding checks passed after the request-rate window reset, including existing-account linking, retry cooldown and suspension with an existing session. Repeated runs can reach the shared hourly limit. The Phase 4A, 4B and 4C rollback checks also passed. TypeScript, ESLint, the production build, 22 unit/geospatial tests, 3 image tests and 10 Playwright tests passed. The browser run used one worker after a map zoom assertion was corrected to observe map scale, since zooming around a centered marker need not move that marker.
