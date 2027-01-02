-- Run as a database operator after migrations, with error-stop enabled.
-- All fictional fixtures and effects are rolled back in this transaction.
begin;
create temporary table test_values(key text primary key, value text);
grant select,insert,update on test_values to authenticated;
insert into auth.users(id,email,email_confirmed_at)
select id,id::text||'@example.invalid',now() from (values
 ('20000000-0000-4000-8000-000000000001'::uuid),
 ('20000000-0000-4000-8000-000000000002'::uuid),
 ('20000000-0000-4000-8000-000000000003'::uuid),
 ('20000000-0000-4000-8000-000000000004'::uuid)) x(id);
insert into public.universities(id,name) values ('30000000-0000-4000-8000-000000000001','Test university');
insert into public.campuses(id,university_id,name,boundary,boundary_status,placement_policy_approved)
select id,'30000000-0000-4000-8000-000000000001',name,
  extensions.st_multi(extensions.st_geomfromtext('POLYGON((-0.01 -0.01,0.01 -0.01,0.01 0.01,-0.01 0.01,-0.01 -0.01))',4326)),
  state, approved
from (values
 ('40000000-0000-4000-8000-000000000001'::uuid,'Test A','approved',true),
 ('40000000-0000-4000-8000-000000000002'::uuid,'Test B','provisional',false)
) x(id,name,state,approved);
insert into unfound_private.approved_areas(campus_id,boundary,approved_at)
select id,boundary,now() from public.campuses where id='40000000-0000-4000-8000-000000000001';
insert into public.memberships(user_id,campus_id,status,verified_at) values
 ('20000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','verified',now()),
 ('20000000-0000-4000-8000-000000000002','40000000-0000-4000-8000-000000000001','verified',now()),
 ('20000000-0000-4000-8000-000000000003','40000000-0000-4000-8000-000000000001','verified',now()),
 ('20000000-0000-4000-8000-000000000004','40000000-0000-4000-8000-000000000002','verified',now());
insert into public.memberships(user_id,campus_id,status) values
 ('20000000-0000-4000-8000-000000000004','40000000-0000-4000-8000-000000000001','pending');
insert into unfound_private.campus_roles(user_id,campus_id,role)
values ('20000000-0000-4000-8000-000000000003','40000000-0000-4000-8000-000000000001','admin');
do $$ begin
  if abs(extensions.st_distance(
    extensions.st_geogfromtext('SRID=4326;POINT(0 0)'),
    extensions.st_geogfromtext('SRID=4326;POINT(0.001 0)')) - 111.32) > 0.1 then
    raise exception 'Distance is not in meters';
  end if;
  if has_table_privilege('authenticated','unfound_private.codes','select') or
    has_table_privilege('authenticated','unfound_private.placements','select') or
    has_table_privilege('authenticated','unfound_private.campus_roles','insert') or
    has_table_privilege('authenticated','unfound_private.assets','insert') or
    has_table_privilege('authenticated','public.treasures','select') then raise exception 'Private data grant'; end if;
end $$;
set local role anon;
do $$ begin
  if has_function_privilege(current_user,'public.explore_treasures(uuid)','execute') or
    has_table_privilege(current_user,'public.treasures','select') then
    raise exception 'Anonymous access unexpectedly granted'; end if;
  begin
    perform public.explore_treasures('40000000-0000-4000-8000-000000000001');
    raise exception 'Anonymous RPC unexpectedly allowed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
do $$ declare result jsonb; begin
  if (select count(*) from public.memberships) <> 1 then raise exception 'Membership RLS leak'; end if;
  begin
    update public.memberships set status='verified';
    raise exception 'Membership update unexpectedly allowed';
  exception when insufficient_privilege then null; end;
  begin
    perform public.admin_set_membership('40000000-0000-4000-8000-000000000001',
      '20000000-0000-4000-8000-000000000001','verified');
    raise exception 'Self verification unexpectedly allowed';
  exception when raise_exception then
    if sqlerrm <> 'Not authorized' then raise; end if;
  end;
  begin
    perform public.publish_treasure('40000000-0000-4000-8000-000000000001',
      jsonb_build_object('safe_placement_confirmed',true,'placement_type','outdoor',
        'expires_at',now()+interval '7 days','zone_lon',1,'zone_lat',1,
        'point_lon',1.0001,'point_lat',1,'radius',30));
    raise exception 'Outside zone accepted';
  exception when raise_exception then
    if sqlerrm <> 'Invalid or unapproved placement' then raise; end if;
  end;
  result := public.publish_treasure('40000000-0000-4000-8000-000000000001',
    jsonb_build_object('title','Test letter','description','A test description for the hunt',
    'category','Letters','difficulty','Easy','anonymous',true,'placement_type','outdoor',
    'zone_lon',0,'zone_lat',0,'point_lon',0.0001,'point_lat',0,'radius',30,
    'expires_at',now()+interval '7 days','safe_placement_confirmed',true,'clues',jsonb_build_array('Public path')));
  insert into test_values values ('id',result->>'id'),('code',result->>'discovery_code');
  if (select count(*) from public.explore_treasures('40000000-0000-4000-8000-000000000001')) <> 1 then
    raise exception 'Listing missing';
  end if;
  if (select value from test_values where key='code') is null then raise exception 'Code missing'; end if;
end $$;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000004',true);
do $$ begin
  if exists(select 1 from public.explore_treasures('40000000-0000-4000-8000-000000000001')) then
    raise exception 'Cross-campus read allowed'; end if;
  if (public.claim_treasure((select value::uuid from test_values where key='id'),
      (select value from test_values where key='code'))->>'ok')::boolean then raise exception 'Cross-campus claim allowed'; end if;
  begin
    perform public.publish_treasure('40000000-0000-4000-8000-000000000002','{}'::jsonb);
    raise exception 'Provisional campus publication allowed';
  exception when raise_exception then
    if sqlerrm <> 'Campus placement policy is not approved' then raise; end if;
  end;
  begin
    insert into storage.objects(bucket_id,name) values ('treasure-photos','fictional-security-test.webp');
    raise exception 'Direct storage upload unexpectedly allowed';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
do $$ declare tid uuid := (select value::uuid from test_values where key='id');
  code text := (select value from test_values where key='code'); listing jsonb; attempt jsonb; i integer; begin
  select x into listing from public.explore_treasures('40000000-0000-4000-8000-000000000001') x;
  if listing->>'creator_name' is not null or listing ? 'creator_id' or listing ? 'discovery_code'
    or listing ? 'point_lon' then raise exception 'Private projection leak'; end if;
  begin
    perform public.edit_treasure(tid,'Changed title','A changed description',array['Clue']);
    raise exception 'Non-owner edit allowed';
  exception when raise_exception then if sqlerrm <> 'Not authorized' then raise; end if; end;
  if (public.claim_treasure(tid,'WRONG')->>'ok')::boolean then raise exception 'Wrong code accepted'; end if;
  if not (public.claim_treasure(tid,code)->>'ok')::boolean then raise exception 'Claim failed'; end if;
  if (public.claim_treasure(tid,code)->>'ok')::boolean then raise exception 'Duplicate claim accepted'; end if;
  for i in 1..3 loop attempt := public.claim_treasure(tid,'WRONG'); end loop;
  if attempt->>'error' <> 'Try again later' then raise exception 'Rate limit not enforced'; end if;
  perform public.report_treasure(tid,'safety','Test report');
end $$;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000003',true);
do $$ begin
  if (select count(*) from public.moderation_queue('40000000-0000-4000-8000-000000000001')) <> 1 then
    raise exception 'Admin queue unavailable'; end if;
  perform public.admin_set_membership('40000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000002','suspended');
  perform public.moderate_report((select (x->>'id')::uuid from
    public.moderation_queue('40000000-0000-4000-8000-000000000001') x limit 1),'dismissed','Reviewed test report');
end $$;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
do $$ begin
  if exists(select 1 from public.explore_treasures('40000000-0000-4000-8000-000000000001')) then
    raise exception 'Suspended member can browse'; end if;
end $$;
reset role;
rollback;
