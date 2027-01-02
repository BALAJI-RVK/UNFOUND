# Phase 6B · Isolated owner testing

The hosted publication screen was blocked because the real campus boundary and
placement policy remain provisional. This is an intentional server-side and
client-side restriction. The owner lab provides an isolated path for testing
without changing either real-campus approval.

The lab is a separate synthetic campus with a fixed fictional boundary and map.
Only an administrator of the real campus can enter or authorize an already
verified campus member. Participants receive a student role in the lab. Access
also requires an active real-campus membership, so revocation or suspension
blocks protected operations. Guest sessions cannot enter the lab. The map
does not use real campus coordinates or transmit device location.

Publication, private coordinates, image processing and discovery use the
existing trusted services. A separate administrator-only cleanup operation
removes a selected lab listing and its dependent records, preserving accounts
and shared images. Failed image removal is queued for the existing maintenance
process. The database migrations are additive and leave applied migrations intact.

Hosted SQL tests use transaction-scoped fictional identities and roll back.
They cover access isolation, real-campus publication denial, publication,
duplicate claims, cleanup and revocation. The administrator's real account was
not modified. Run the hosted checks with
`./supabase/tests/verify_phase6b3.ps1` from the repository root. Playwright also
exercises publication and claiming in two separate browser sessions at 390 and
1440 pixels using mocked network responses. See [owner testing](OWNER_TESTING.md)
for the two-device procedure.

The hosted database test also confirms the real campus remains provisional and
unapproved for placement. Its transaction leaves no test users or lab treasures.
The image-service cleanup endpoint was deployed to the approved development
project. A real owner-account publication and storage cleanup still require
the owner's device test.
Physical-device verification remains with the owner.
