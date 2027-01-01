# Proposed database schema

## Phase 4A implementation

The versioned SQL in [supabase/migrations](../supabase/migrations) is the current proposed schema. It has not been applied to the hosted project. Universities, campuses, profiles, memberships, buildings, floors, treasures, clues, claims and reports are relational tables. Roles, approved areas, placements, code verifiers, asset metadata, moderation audit records and rate counters live in `unfound_private`.

Authenticated clients have direct access only to their own profile and membership and approved campus reference data. Treasure projections and mutations use checked RPCs. The seeded Vaddeswaram boundary is provisional, with placement approval disabled and no approved areas. See [the migration guide](../supabase/README.md) for bootstrap and verification.

Use UUID primary keys, UTC timestamps and foreign keys. This is a logical proposal for review, not a migration.

| Table | Fields and relationships |
|---|---|
| campuses | name, boundary geometry MultiPolygon SRID 4326, version, active |
| memberships | user_id references auth.users, campus_id, verified_at, expires_at, status; unique user and campus |
| profiles | user_id references auth.users, display_name, avatar_asset_id; no email in public projections |
| buildings | campus_id, name, approved; floors in building_floors with unique building and floor label |
| treasures | creator_id, campus_id, title, description, category, difficulty, clues, anonymity, state, placement_type, public_zone, building_id, floor_id, expiry, version |
| private.placements | treasure_id unique, exact point if needed, optional permitted room, code verifier; no client grants |
| claims | treasure_id, finder_id, status, proof_asset_id, timestamps; at most one live pending or confirmed claim per treasure via partial unique index |
| assets | owner_id, private object key unique, purpose, bytes, dimensions, validation state, timestamps |
| reports | reporter_id, treasure_id, reason, details, status, reviewed_by |
| moderation_actions | actor_id, target, action, reason, timestamp; append only |
| private.roles | user_id, campus_id, role, granted_by; trusted administration only |

Use constraints for allowed states, category and difficulty values, dimensions and positive sizes. Enforce indoor building and floor consistency and campus membership in transactional functions. Lock a per-user membership row while checking the three active treasure limit to prevent concurrent creation. Lock the treasure row during claim transitions and check expiry and state inside the transaction. Keep pending claims separate from treasure state.

Index membership user and status, treasure campus and state, creator and created_at, claim finder and created_at, report status and created_at. Add GiST indexes for spatial boundary and search geometry queries. Use geography for meter distances or an appropriate projected CRS.

## RLS plan

Enable RLS on all exposed tables and default deny. Grant only required operations. Verified active members may read safe treasure projections for their campus. Use explicit safe columns and invoker security views where supported. Anonymous creator IDs must not appear in those projections. Owners may read their own history and drafts through restricted endpoints. Mutations go through validated functions or trusted handlers. Reporters can submit and view their own reports. Moderators receive campus scoped permissions from trusted role records. Deny direct access to private schemas and code verifiers.

Test cross campus access, anonymous identity leakage, owner spoofing, suspended membership, privileged function execution and concurrent claims. Restrict function grants and set a fixed search_path for security definer functions. Storage policies restrict objects by owner and purpose.
