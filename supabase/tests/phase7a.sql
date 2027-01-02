-- Fictional, transaction-scoped checks for Phase 7A indoor publication.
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
set local role authenticated;
select set_config('request.jwt.claim.sub','81000000-0000-4000-8000-000000000001',true);
do $$ declare c uuid:='83000000-0000-4000-8000-000000000001'; p jsonb; card jsonb; payload jsonb; req uuid:=gen_random_uuid();
begin
  payload:=jsonb_build_object('title','Test letter','description','A fictional public placement','category','Letters',
    'difficulty','Easy','placement_type','indoor','building_name','Unlisted Annex','floor_label','Gallery',
    'indoor_description','At the public lobby','discovery_code_version',2,'safe_placement_confirmed',true,
    'expires_at',now()+interval '1 day','clues',jsonb_build_array('Read the sign'));
  begin
    perform public.publish_treasure_once(c,gen_random_uuid(),payload-'safe_placement_confirmed');
    raise exception 'Safety bypass';
  exception when raise_exception then if sqlerrm<>'Safe placement confirmation required' then raise; end if; end;
  p:=public.publish_treasure_once(c,req,payload);
  select x into card from public.explore_treasures(c) x where x->>'id'=p->>'id';
  if card->>'building_name' is distinct from 'Unlisted Annex' or card->>'floor_label' is distinct from 'Gallery'
    or card->>'building_lon' is not null or card->>'building_lat' is not null
    or exists(select from public.buildings where name='Unlisted Annex')
    or exists(select from public.directory_candidates(c)) then raise exception 'Directory or projection failed'; end if;
  if public.publish_treasure_once(c,req,payload)->>'id' is distinct from p->>'id' then raise exception 'Replay created duplicate'; end if;
  insert into results values('card',card);
end $$;
select set_config('request.jwt.claim.sub','81000000-0000-4000-8000-000000000003',true);
do $$ declare c uuid:='83000000-0000-4000-8000-000000000001'; b uuid; begin
  select id into strict b from public.directory_candidates(c) where name='Unlisted Annex';
  perform public.associate_building_location(c,b,0.001,0.001,'Synthetic rollback fixture');
  if not exists(select from public.explore_treasures(c) x where x->>'building_lon' is not null) then raise exception 'Association failed'; end if;
end $$;
reset role;
rollback;
