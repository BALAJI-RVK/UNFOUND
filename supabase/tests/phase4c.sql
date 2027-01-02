-- Fictional, transaction-scoped checks for Phase 4C projections and retries.
begin;
insert into auth.users(id,email,email_confirmed_at)
select id,id::text||'@example.invalid',now() from (values
 ('81000000-0000-4000-8000-000000000001'::uuid),('81000000-0000-4000-8000-000000000002'::uuid),
 ('81000000-0000-4000-8000-000000000003'::uuid),('81000000-0000-4000-8000-000000000004'::uuid)) x(id);
insert into public.universities(id,name) values ('82000000-0000-4000-8000-000000000001','Fictional projection university');
insert into public.campuses(id,university_id,name,boundary,boundary_status,placement_policy_approved)
values ('83000000-0000-4000-8000-000000000001','82000000-0000-4000-8000-000000000001',
  'Fictional projection campus',extensions.st_multi(extensions.st_makeenvelope(-0.01,-0.01,0.01,0.01,4326)),'approved',true),
 ('83000000-0000-4000-8000-000000000002','82000000-0000-4000-8000-000000000001',
  'Fictional other campus',null,'provisional',false);
insert into unfound_private.approved_areas(campus_id,boundary,approved_at)
select id,boundary,now() from public.campuses where id='83000000-0000-4000-8000-000000000001';
insert into public.memberships(user_id,campus_id,status,verified_at) values
 ('81000000-0000-4000-8000-000000000001','83000000-0000-4000-8000-000000000001','verified',now()),
 ('81000000-0000-4000-8000-000000000002','83000000-0000-4000-8000-000000000001','verified',now()),
 ('81000000-0000-4000-8000-000000000003','83000000-0000-4000-8000-000000000001','verified',now()),
 ('81000000-0000-4000-8000-000000000004','83000000-0000-4000-8000-000000000002','verified',now());
insert into unfound_private.campus_roles(user_id,campus_id,role)
values ('81000000-0000-4000-8000-000000000003','83000000-0000-4000-8000-000000000001','admin');
create temporary table results(k text primary key,v jsonb);
grant select,insert on results to authenticated;
do $$ begin
  if has_function_privilege('anon','public.campus_collection_page(uuid,text,integer,integer)','execute') or
    has_function_privilege('authenticated','unfound_private.treasure_card(uuid)','execute') or
    has_table_privilege('authenticated','unfound_private.publication_requests','select') then
    raise exception 'Private grant exposed'; end if;
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub','81000000-0000-4000-8000-000000000001',true);
do $$ declare payload jsonb; first jsonb; second jsonb; begin
  payload := jsonb_build_object('title','Fictional letter','description','A fictional test letter',
    'category','Letters','difficulty','Easy','anonymous',true,'placement_type','outdoor',
    'zone_lon',0,'zone_lat',0,'point_lon',0.0001,'point_lat',0,'radius',30,
    'zone_preview_id',public.preview_treasure_zone('83000000-0000-4000-8000-000000000001',0.0001,0,30)->>'id',
    'expires_at',now()+interval '7 days','safe_placement_confirmed',true,'clues',jsonb_build_array('Public path'));
  first := public.publish_treasure_once('83000000-0000-4000-8000-000000000001','84000000-0000-4000-8000-000000000001',payload);
  second := public.publish_treasure_once('83000000-0000-4000-8000-000000000001','84000000-0000-4000-8000-000000000001',payload);
  if first->>'id' <> second->>'id' or first->>'discovery_code'=second->>'discovery_code' then
    raise exception 'Retry did not retain listing and rotate code'; end if;
  insert into results values ('result',second);
  if (public.campus_stats('83000000-0000-4000-8000-000000000001')->>'created')::integer <> 1 then
    raise exception 'Incorrect owner count'; end if;
  if (select count(*) from public.campus_collection_page('83000000-0000-4000-8000-000000000001','owned',0,50)) <> 1 then
    raise exception 'Owner page missing'; end if;
end $$;
select set_config('request.jwt.claim.sub','81000000-0000-4000-8000-000000000004',true);
do $$ begin
  if public.campus_stats('83000000-0000-4000-8000-000000000001') is not null or
    exists(select 1 from public.campus_collection_page('83000000-0000-4000-8000-000000000001','all',0,50)) or
    public.campus_treasure_detail('83000000-0000-4000-8000-000000000001',
      (select (v->>'id')::uuid from results where k='result')) is not null then
    raise exception 'Cross-campus projection leak'; end if;
end $$;
select set_config('request.jwt.claim.sub','81000000-0000-4000-8000-000000000002',true);
do $$ declare tid uuid := (select (v->>'id')::uuid from results where k='result'); card jsonb; begin
  card := public.campus_treasure_detail('83000000-0000-4000-8000-000000000001',tid);
  if card is null or card->>'creator_name' is not null or card ? 'exact_point' or card ? 'discovery_code'
    or card ? 'creator_id' then raise exception 'Private projection leak'; end if;
  perform public.report_treasure(tid,'safety','Fictional review');
end $$;
reset role;
update public.treasures set state='missing' where id=(select (v->>'id')::uuid from results where k='result');
set local role authenticated;
select set_config('request.jwt.claim.sub','81000000-0000-4000-8000-000000000002',true);
do $$ begin
  if public.campus_treasure_detail('83000000-0000-4000-8000-000000000001',
      (select (v->>'id')::uuid from results where k='result')) is not null then
    raise exception 'Ordinary member can inspect missing listing'; end if;
end $$;
select set_config('request.jwt.claim.sub','81000000-0000-4000-8000-000000000003',true);
do $$ begin
  if public.campus_treasure_detail('83000000-0000-4000-8000-000000000001',
      (select (v->>'id')::uuid from results where k='result')) is null then
    raise exception 'Moderator cannot review reported listing'; end if;
end $$;
reset role;
rollback;
