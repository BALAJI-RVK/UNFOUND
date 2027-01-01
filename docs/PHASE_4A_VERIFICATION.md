# Phase 4A hosted verification

This is the historical Phase 4A result. Phase 4B subsequently disabled public signup and added trusted image processing. See [Phase 4B](PHASE_4B.md).

## Target and deployment

The approved development target is `zlscqmpfmkfrfjwqifsb`. Supabase labels it `production`. The linked reference and explicit CLI target matched. Before deployment, the catalog had no public application tables, UNFOUND private schema, auth users, Storage buckets or objects. The existing public RLS helper was attached to a Supabase event trigger. The five-migration dry run succeeded without seeds or role changes.

The supported CLI push applied these migrations in order. The remote migration list matched all five local versions.

| Version | Purpose |
|---|---|
| `20270101000100` | Core schema, private tables and spatial indexes |
| `20270101000200` | RLS, grants and membership helpers |
| `20270101000300` | Checked treasure and moderation RPCs |
| `20270101000400` | Private Storage buckets and restrictive policy |
| `20270101000500` | Provisional campus boundary |

## Catalog results

- PostGIS and pgcrypto are installed in `extensions`.
- All 10 public and 7 private application tables have RLS enabled. The expected seven public policies and the restrictive Storage policy are present.
- All 15 public RPCs have fixed empty search paths, security-definer execution and no anonymous execution grant. Private helpers have fixed search paths and restricted grants.
- The campus boundary, approved-area and treasure-zone GiST indexes are valid. No invalid application constraints or indexes were found.
- `treasure-photos`, `discovery-proofs` and `avatars` are private, WebP-only buckets with respective limits of 150,000, 150,000 and 30,000 bytes.
- The seeded boundary is valid and nonempty, with provisional status, placement approval disabled and zero approved areas.

## Runtime results

The rollback-only [security suite](../supabase/tests/phase4a.sql) passed on the hosted database. It exercised anonymous RPC denial, unverified and cross-campus denial, verified membership, self-verification and private-data grant denial, owner restrictions, private projection, invalid codes, rate limiting, duplicate claims, PostGIS distance and zone checks, direct Storage upload denial, moderation and suspension, and publication denial for an unapproved campus.

The [concurrency check](../supabase/tests/verify_concurrent_claims.ps1) ran two overlapping sessions against a randomly identified fictional campus. One claim was confirmed and the duplicate was rejected. The first run exposed a test harness issue with read-only `DO` statements. The harness was corrected to use a read-only `SELECT`, and the full check passed on rerun. Fictional fixtures were removed after both runs.

## Remaining gates

- The frontend still uses simulated accounts and local data. No real frontend authentication or publishing was connected.
- Trusted image validation, re-encoding, upload quotas, authorized delivery and cleanup jobs remain to be implemented before uploads can be enabled. Bucket MIME and size limits alone do not validate image content.
- Campus boundaries, approved placement areas, eligibility procedures and administrator bootstrap require institutional approval. No real campus approval was granted.
- No authentication configuration was changed. A read-only Auth settings check returned `disable_signup=false` and the email provider enabled. Public signup was already permitted by the project configuration; this deployment did not enable it. Disable signup before exposing the project to users if the pilot requires closed registration. Verified campus membership is still required for treasure access and publication.
- No paid resources or plan changes were made. Production readiness requires further operational and security review.
