-- Read-only metadata review. No user records or credentials are returned.
select jsonb_build_object(
  'tables_without_rls', coalesce((select jsonb_agg(n.nspname||'.'||c.relname order by c.relname)
    from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where c.relkind='r' and (n.nspname='unfound_private' or n.nspname='public' and c.relname in
      ('universities','campuses','profiles','memberships','buildings','building_floors','treasures',
       'treasure_clues','claims','reports')) and not c.relrowsecurity), '[]'::jsonb),
  'public_definers_without_fixed_path', coalesce((select jsonb_agg(p.proname order by p.proname)
    from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.prosecdef
    and p.prorettype <> 'pg_catalog.event_trigger'::regtype
    and not coalesce(p.proconfig @> array['search_path=""'],false)), '[]'::jsonb),
  'anonymous_executable_definers', coalesce((select jsonb_agg(p.proname order by p.proname)
    from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.prosecdef
    and p.prorettype <> 'pg_catalog.event_trigger'::regtype
    and has_function_privilege('anon',p.oid,'execute')), '[]'::jsonb),
  'private_schema_browser_usage', has_schema_privilege('anon','unfound_private','usage') or
    has_schema_privilege('authenticated','unfound_private','usage'),
  'private_table_browser_select_grants', coalesce((select jsonb_agg(c.relname order by c.relname)
    from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='unfound_private' and c.relkind='r'
    and (has_table_privilege('anon',c.oid,'select') or has_table_privilege('authenticated',c.oid,'select'))), '[]'::jsonb),
  'provisional_campus', (select jsonb_build_object('boundary_status',boundary_status,
    'placement_policy_approved',placement_policy_approved) from public.campuses
    where id='10000000-0000-4000-8000-000000000002'),
  'storage_buckets', (select jsonb_agg(jsonb_build_object('id',id,'public',public) order by id)
    from storage.buckets where id in ('avatars','treasure-photos','discovery-proofs')),
  'remaining_test_auth_users', (select count(*) from auth.users where email like 'unfound-test-%@example.invalid'),
  'remaining_test_requests', (select count(*) from unfound_private.access_requests where email like 'unfound-test-%@example.invalid')
);
