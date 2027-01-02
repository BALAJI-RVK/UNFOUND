# Database schema

## Phase 5A.3 access records

Private guest identities, sessions, nonces and rate windows support scoped capabilities. Claims and reports reference either an Auth user or a guest identity. Manual invitations store token hashes and status, while creator attestations record administrator approval. Service-only functions enforce guest access. See [Phase 5A.3](PHASE_5A3_ACCESS.md).

The versioned SQL in [supabase/migrations](../supabase/migrations) defines the hosted Phase 4A schema. See [verification results](PHASE_4A_VERIFICATION.md) for the deployed inventory. Applied migrations are immutable.

| Tables | Purpose |
|---|---|
| `universities`, `campuses` | University and campus references, including a provisional or approved multipolygon boundary |
| `profiles`, `memberships` | User profile and campus verification status with optional expiry |
| `buildings`, `building_floors` | Campus-scoped indoor labels and historical approval flags. Text publication can create unverified labels. Only independently verified positions qualify for markers. |
| `treasures`, `treasure_clues` | Public search-zone or indoor references, lifecycle state and ordered clues |
| `claims`, `reports` | Finder claims and campus moderation reports |
| `unfound_private.campus_roles`, `unfound_private.approved_areas` | Operator-managed administrator roles and approved placement polygons |
| `unfound_private.placements`, `unfound_private.codes` | Exact placement and hashed discovery code verifier |
| `unfound_private.assets`, `unfound_private.moderation_actions`, `unfound_private.rate_windows` | Validated image metadata, moderation audit and rate counters |

Foreign keys and checks enforce campus/building/floor consistency, allowed states and image limits. A partial unique index permits one live claim per treasure. Publication serializes per user and claim processing locks the treasure row. GiST indexes cover campus boundaries, approved areas and public search zones. Geographic distance and buffering use PostGIS geography in meters.

All application tables have RLS enabled. Direct client grants are limited to self-profile and membership reads, display-name updates, and scoped campus reference reads. Treasure and moderation access uses checked RPCs with explicit projections. Private tables have no browser grants. Security-definer functions use fixed empty search paths. The private Storage buckets deny browser access until trusted image handling is implemented.

The seeded campus boundary remains provisional, with placement approval disabled and no approved areas. Administrator bootstrap and campus approval require an authorized operator and institutional review.
