-- Read-only inventory for a linked Supabase development project.
select jsonb_build_object(
  'extensions', (select jsonb_object_agg(e.extname,n.nspname) from pg_extension e
    join pg_namespace n on n.oid=e.extnamespace where e.extname in ('postgis','pgcrypto')),
  'tables', (select jsonb_agg(jsonb_build_object('name',n.nspname||'.'||c.relname,
    'rls',c.relrowsecurity) order by n.nspname,c.relname) from pg_class c
    join pg_namespace n on n.oid=c.relnamespace where c.relkind='r' and
    (n.nspname='unfound_private' or n.nspname='public' and c.relname in
      ('universities','campuses','profiles','memberships','buildings','building_floors',
       'treasures','treasure_clues','claims','reports'))),
  'policies', (select jsonb_agg(jsonb_build_object('schema',schemaname,'table',tablename,
    'name',policyname,'mode',permissive) order by schemaname,tablename,policyname)
    from pg_policies where (schemaname='public' and policyname in
      ('profile_self_read','profile_self_edit','membership_self_read','campus_member_read',
       'university_member_read','building_member_read','floor_member_read'))
    or schemaname='storage' and policyname='unfound_storage_browser_deny'),
  'functions', (select jsonb_agg(jsonb_build_object('name',n.nspname||'.'||p.proname,
    'definer',p.prosecdef,'fixed_path',coalesce(p.proconfig @> array['search_path=""'],false),
    'anon_execute',has_function_privilege('anon',p.oid,'execute')) order by n.nspname,p.proname)
    from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='unfound_private'
      or n.nspname='public' and p.proname in ('admin_set_membership','publish_treasure',
      'claim_treasure','confirm_claim','report_treasure','moderate_report','change_treasure_state',
      'edit_treasure','explore_treasures','my_treasure_history','moderation_queue',
      'available_campuses','request_membership','pending_claims','membership_review_queue')),
  'invalid_indexes', (select count(*) from pg_index i join pg_class c on c.oid=i.indrelid
    join pg_namespace n on n.oid=c.relnamespace where n.nspname in ('unfound_private','public')
      and not i.indisvalid),
  'invalid_constraints', (select count(*) from pg_constraint c join pg_namespace n on n.oid=c.connamespace
    where n.nspname in ('public','unfound_private') and not c.convalidated),
  'spatial_indexes', (select jsonb_agg(indexname order by indexname) from pg_indexes
    where schemaname in ('public','unfound_private') and indexdef ilike '%using gist%'),
  'buckets', (select jsonb_agg(jsonb_build_object('id',id,'public',public,'limit',file_size_limit,
    'mime',allowed_mime_types) order by id) from storage.buckets
    where id in ('treasure-photos','discovery-proofs','avatars')),
  'campus', (select jsonb_build_object('status',boundary_status,'policy_approved',placement_policy_approved,
    'valid',extensions.st_isvalid(boundary),'empty',extensions.st_isempty(boundary)) from public.campuses
    where id='10000000-0000-4000-8000-000000000002'),
  'approved_areas', (select count(*) from unfound_private.approved_areas)
);
