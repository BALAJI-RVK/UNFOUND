# Phase 4A database foundation

The five migrations are applied to the designated UNFOUND development project. Its Supabase label is `production`, so always verify the project reference before any hosted command. See [hosted verification](../docs/PHASE_4A_VERIFICATION.md). The frontend remains in demo mode.

## Migration order

1. `20270101000100_core_schema.sql` creates relational and private schemas, PostGIS types, constraints and indexes.
2. `20270101000200_access.sql` enables RLS, grants limited access and adds membership helpers and profile provisioning.
3. `20270101000300_treasure_rpc.sql` adds checked publication, claims, history, reporting and moderation RPCs.
4. `20270101000400_private_storage.sql` defines private image buckets and denies browser access.
5. `20270101000500_provisional_campus.sql` imports the OSM candidate with approval disabled.

Applied migrations are immutable. Add a new corrective migration for subsequent changes.

## Verification

Use the linked CLI only after confirming the intended environment and authorization. The following commands target the designated development project explicitly.

```powershell
Get-Content supabase/.temp/project-ref
npx supabase migration list --remote=zlscqmpfmkfrfjwqifsb
npx supabase db query --remote=zlscqmpfmkfrfjwqifsb --read-only --file supabase/tests/hosted_inventory.sql --output-format json
```

`phase4a.sql` runs fictional authorization and spatial checks inside a transaction that rolls back. It requires an operator connection. Review the script and target before running it.

```powershell
npx supabase db query --remote=zlscqmpfmkfrfjwqifsb --file supabase/tests/phase4a.sql --yes
```

`verify_concurrent_claims.ps1` creates randomly identified fictional records, runs two overlapping claim sessions and removes only the marked fixtures in `finally`. It is restricted to the approved project reference. Run it from the repository root with explicit authorization. An interrupted process can leave fixtures behind. Check for the `UNFOUND fictional concurrency` marker and reconcile only the matching run with an operator.

```powershell
./supabase/tests/verify_concurrent_claims.ps1
```

For local testing, use a separately configured disposable Supabase stack and run the rollback SQL with `psql -X -v ON_ERROR_STOP=1`. Never reset a hosted database.

## Operator bootstrap

An authorized operator must verify the campus and manually provision the first administrator with verified membership and a matching `unfound_private.campus_roles` row. No administrator or student is seeded. Use `request_membership` for pending requests and `admin_set_membership` for review. Campus approval and approved-area polygons require institutional review.

## Phase 4B requirements

The browser cannot read or write these Storage buckets. A trusted handler must authenticate callers, enforce campus membership and upload quotas, decode and re-encode images with metadata removed, validate dimensions and byte limits, upload using server-only credentials, and register validated asset metadata. Deliver authorized images through short-lived URLs. Restrict proof access to the finder, creator and authorized moderators as appropriate.

Use a quarantine or transient upload pipeline. Delete abandoned uploads after 24 hours and unreferenced expired assets after 30 days subject to approved retention and moderation holds. Reconcile storage objects and asset rows using a trusted scheduled job. Prune old rate windows. Implement upload concurrency controls and network abuse limits before enabling uploads.
