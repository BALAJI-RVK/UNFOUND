# Security and privacy

## Proposed guest and creator separation

The revised model requires server-side guest, creator and administrator distinctions. Supabase anonymous identities use the authenticated database role. Proximity is temporary and spoofable, and cannot establish identity. Existing closed-registration controls remain in force. See [Phase 5A.3](PHASE_5A3_ACCESS.md).

## Database and image controls

The deployed migrations use RLS and explicit grants for exposed tables. Private tables have no browser grants. Checked security-definer RPCs use an empty search path and fully qualified objects. Membership and administrator roles are operator controlled. Publication requires an approved boundary, approved placement policy and approved area or indoor building and floor. The seeded campus is provisional and cannot publish.

Discovery codes use 128 random bits and store only SHA-256 verifiers. The code is returned to the creator at creation. Claims lock the treasure and use a unique live-claim index. Failed guesses return normally so database rate counters persist. Database digest comparison is not guaranteed constant-time. Network-level abuse controls and further review remain pilot gates.

Private Storage buckets deny direct browser access. The trusted image service validates and re-encodes bounded images, removes metadata, enforces upload quotas and issues short-lived authorized URLs. See [Phase 4B](PHASE_4B.md) for limits and cleanup. Schedule and monitor the operator cleanup job before a pilot.

Hosted authorization, PostGIS, concurrency and image checks passed in the designated development project. See [Phase 4A](PHASE_4A_VERIFICATION.md) and [Phase 4B](PHASE_4B.md) for evidence and remaining limitations.

## Trust boundaries

Treat the browser, uploaded files, GPS and client supplied identifiers as untrusted. Enforce authorization in database policies and trusted handlers. Keep service credentials server side and out of logs. Public here means visible to verified campus members, not the open internet.

## Identity and access

Phase 5A.2 adds a private student access queue, server-verified invitations, current-membership checks and suspension. See [administrator onboarding](PHASE_5A2.md) for retention, operational limits and activation. Email ownership and administrator approval are both required for campus access.

Confirm the university email domain and eligibility with KL University. Require email confirmation and trusted membership activation. Domain ownership alone may include staff or former students, so define a renewal and revocation process. Disable anonymous sign in for protected access. Never trust editable user metadata for roles. Require stronger authentication for moderators and audit their actions.

Use RLS for active campus membership and ownership. Keep private placements, email addresses, role grants and code verifiers outside exposed projections. Anonymity hides identity from peers while preserving accountability to authorized moderators. Avoid exposing owner IDs through joins, media paths or claim responses.

## Discovery and abuse

Generate high entropy random discovery codes on the server. Deliver once to the creator for placement with the object. Store a keyed verifier using a server held secret, with constant time comparison in a trusted handler. Never log codes. Rotate or revoke compromised codes. Rate limit by account and treasure plus network signals, with bounded retry windows and generic errors. Apply limits to creation, reports and uploads too.

Verify the code before a trusted atomic claim transaction. Recheck membership, expiry, state and verifier version under lock. Restrict the claim transaction to trusted callers so clients cannot bypass code verification. Enforce uniqueness for live claims. For creator confirmation, reserve pending claims with a timeout and prevent self claims. GPS alone cannot authorize a claim. Code sharing and physical theft remain possible. Use reports and optional proof to investigate.

## Uploads and moderation

Allow only image uploads to private quarantine with short lived authorization. Decode and validate actual content, size, dimensions and format on trusted infrastructure. Re-encode to WebP, strip metadata including EXIF and reject malformed or oversized files. Enforce byte limits before decoding and resource limits during decoding. Serve approved images through authorized short lived URLs. Clean up abandoned uploads.

Require safe placement acknowledgement and provide reporting for hazards, harassment, privacy and missing items. Moderators can hide content and suspend membership with an audit reason. Limit access to proof photos and avoid faces or identifying details. Define retention and appeals with university stakeholders before launch.

## Threat review

| Threat | Mitigation |
|---|---|
| Cross campus access or privilege escalation | RLS, trusted membership and role records, negative authorization tests |
| Location scraping | Independent public zones, no private points in responses, request limits |
| Duplicate or fraudulent claims | Secret verification, rate limits, row locks, unique constraints, review |
| Malicious uploads | Quarantine, content decoding and limits, metadata removal |
| Unsafe placements | Approved area rules, reporting, rapid moderation and removal |
| Account takeover | Confirmed email, session protection, moderator MFA, revocation |

Review retention, incident response, regional data handling and institutional approval before pilot. Redact logs and never store continuous location history. See [Supabase storage access control](https://supabase.com/docs/guides/storage/security/access-control) and [production security checklist](https://supabase.com/docs/guides/security/production-checklist).
