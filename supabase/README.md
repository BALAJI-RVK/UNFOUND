# Phase 4A database foundation

Migrations are proposed for review. **Do not apply to the linked hosted project yet.** The CLI reported the linked target as production during the dry run. Confirm the intended development project and obtain approval before any hosted application.

## Migration order

1. `20270101000100_core_schema.sql` creates the relational and private schemas, PostGIS types, constraints and indexes.
2. `20270101000200_access.sql` enables RLS, grants limited access and adds membership helpers and profile provisioning.
3. `20270101000300_treasure_rpc.sql` adds checked publication, claims, history, reporting and moderation RPCs.
4. `20270101000400_private_storage.sql` defines private image buckets and denies browser access.
5. `20270101000500_provisional_campus.sql` imports the OSM candidate with approval disabled.

## Local verification

Use a disposable local Supabase stack with Docker running. From the repository root:

```powershell
npx supabase start
npx supabase db reset --local
# Obtain the local database connection details from your local CLI status.
# Supply the local connection as DATABASE_URL in your shell without committing it.
psql -X -v ON_ERROR_STOP=1 "$env:DATABASE_URL" -f supabase/tests/phase4a.sql
```

The reset destroys the local database. Never point the test at a hosted database. The test transaction rolls back its synthetic fixtures. It covers role isolation, cross-campus denial, spatial distance, ownership, duplicate claims, moderation and suspension. Add two-session race tests and storage upload tests when the local stack is available. The SQL parser check performed during Phase 4A validates SQL syntax only and does not execute PL/pgSQL or policies.

## Operator bootstrap

After approval and migration application, an authorized database operator must verify the intended campus and manually provision the first administrator with a verified membership and a matching row in `unfound_private.campus_roles`. No administrator or student is seeded. Use the authenticated `request_membership` RPC for pending requests and `admin_set_membership` for review. Roles can only be granted by an operator. Campus approval and approved-area polygons require institutional review.

## Phase 4B requirements

The browser cannot read or write these Storage buckets. A trusted handler must authenticate callers, enforce campus membership, enforce per-user upload attempt and daily byte quotas, decode and re-encode images with metadata removed, validate dimensions and byte limits, upload using server-only credentials, and register validated asset metadata. Deliver approved images with short-lived authorized URLs. Never expose service-role credentials. Restrict proof access to the finder, creator and authorized moderators as appropriate.

Use a quarantine or transient upload pipeline. Delete abandoned uploads after 24 hours and unreferenced expired assets after 30 days subject to approved retention and moderation holds. Reconcile storage objects and asset rows using a trusted scheduled job. Prune old rate windows. Implement upload concurrency controls and network abuse limits before enabling uploads.

The demo remains the active frontend. No hosted migration or upload handler has been deployed.
