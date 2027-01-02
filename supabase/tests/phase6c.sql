-- Transactional authorization and geography checks. No owner records are changed.
begin;
insert into auth.users(id,email,email_confirmed_at) select id,id::text||'@example.invalid',now() from (values
 ('96100000-0000-4000-8000-000000000001'::uuid),('96100000-0000-4000-8000-000000000002'::uuid),
 ('96100000-0000-4000-8000-000000000003'::uuid)) v(id);
insert into unfound_private.lab_test_identities values
 ('96100000-0000-4000-8000-000000000001',now()+interval '1 hour'),
 ('96100000-0000-4000-8000-000000000002',now()+interval '1 hour');
insert into unfound_private.owner_lab_access(user_id) values
 ('96100000-0000-4000-8000-000000000001'),('96100000-0000-4000-8000-000000000002');
insert into public.memberships(user_id,campus_id,status,verified_at) values
 ('96100000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000003','verified',now()),
 ('96100000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000003','verified',now()),
 -- Even an accidentally added home membership cannot grant a test identity access.
 ('96100000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002','verified',now());
insert into unfound_private.campus_roles(user_id,campus_id,role) values
 ('96100000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000003','admin');
create temporary table result(k text primary key,v jsonb);
grant select,insert on result to authenticated;
set local role authenticated;
select set_config('request.jwt.claim.sub','96100000-0000-4000-8000-000000000001',true);
do $$ declare z jsonb; pub jsonb; begin
  if (public.campus_access('10000000-0000-4000-8000-000000000002')->>'member')::boolean then raise exception 'Test identity escaped lab'; end if;
  z:=public.preview_treasure_zone('10000000-0000-4000-8000-000000000003',0,0,30);
  if z is null or z ? 'point' or z ? 'point_lon' or z ? 'point_lat' then raise exception 'Invalid preview'; end if;
  if extensions.st_dwithin(extensions.st_setsrid(extensions.st_makepoint((z->>'lon')::float8,(z->>'lat')::float8),4326)::extensions.geography,
    extensions.st_setsrid(extensions.st_makepoint(0,0),4326)::extensions.geography,1) then raise exception 'Private point exposed'; end if;
  insert into result values('preview',z);
  pub:=public.publish_treasure_once('10000000-0000-4000-8000-000000000003','96200000-0000-4000-8000-000000000001',
    jsonb_build_object('title','Fictional outdoor check','description','A fictional test description.','category','Letters','difficulty','Easy',
    'placement_type','outdoor','zone_preview_id',z->>'id','safe_placement_confirmed',true,
    'expires_at',now()+interval '1 day','clues',jsonb_build_array('Public path')));
  insert into result values('publication',pub);
  if not exists(select 1 from public.explore_treasures('10000000-0000-4000-8000-000000000003') x
    where x->>'id'=pub->>'id' and x ? 'building_lon') then raise exception 'Explore projection missing'; end if;
  pub:=public.publish_treasure_once('10000000-0000-4000-8000-000000000003','96200000-0000-4000-8000-000000000003',
    jsonb_build_object('title','Fictional indoor check','description','A fictional indoor description.','category','Letters','difficulty','Easy',
    'placement_type','indoor','building_id','30000000-0000-4000-8000-000000000004','floor_id',
    (select id from public.building_floors where building_id='30000000-0000-4000-8000-000000000004' and label='Floor 12'),
    'safe_placement_confirmed',true,'expires_at',now()+interval '1 day','clues',jsonb_build_array('Public hall')));
  if not exists(select 1 from public.explore_treasures('10000000-0000-4000-8000-000000000003') x
    where x->>'id'=pub->>'id' and x->>'building_lon' is not null and x->>'floor_label'='Floor 12')
    then raise exception 'Indoor map projection missing'; end if;
  if exists(select 1 from public.campus_treasure_detail('10000000-0000-4000-8000-000000000003',(pub->>'id')::uuid) x
    where x ?| array['point_lon','point_lat','exact_point','discovery_code','room_hint']) then raise exception 'Private data leaked'; end if;
  if public.request_indoor_place('10000000-0000-4000-8000-000000000003','Fictional review','Mezzanine')<>'pending'
    then raise exception 'Request failed'; end if;
  perform public.request_indoor_place('10000000-0000-4000-8000-000000000003','Fictional review','Mezzanine');
  if (select count(*) from public.indoor_place_queue('10000000-0000-4000-8000-000000000003') x
    where x->>'building'='Fictional review' and x->>'floor'='Mezzanine')<>1 then raise exception 'Duplicate request'; end if;
  insert into result select 'request',x from public.indoor_place_queue('10000000-0000-4000-8000-000000000003') x
    where x->>'building'='Fictional review' and x->>'floor'='Mezzanine';
  if public.preview_treasure_zone('10000000-0000-4000-8000-000000000003',1,1,30)->>'error' is distinct from 'outside_boundary' then raise exception 'Outside zone accepted'; end if;
  if has_function_privilege('authenticated','public.publish_treasure(uuid,jsonb)','execute') or
    has_function_privilege('authenticated','public.publish_treasure_once_internal(uuid,uuid,jsonb)','execute') then raise exception 'Internal publisher exposed'; end if;
end $$;
select set_config('request.jwt.claim.sub','96100000-0000-4000-8000-000000000002',true);
do $$ declare r jsonb; begin
  if exists(select 1 from public.indoor_place_queue('10000000-0000-4000-8000-000000000003')) then raise exception 'Queue leaked'; end if;
  begin perform public.review_indoor_place((select (v->>'id')::uuid from result where k='request'),true);
    raise exception 'Unauthorized review'; exception when raise_exception then if sqlerrm<>'Not authorized' then raise; end if; end;
  begin perform public.publish_treasure_once('10000000-0000-4000-8000-000000000003','96200000-0000-4000-8000-000000000002',
    jsonb_build_object('placement_type','outdoor','zone_preview_id',(select v->>'id' from result where k='preview')));
    raise exception 'Foreign preview accepted'; exception when raise_exception then if sqlerrm<>'Location preview expired' then raise; end if; end;
  r:=public.claim_treasure((select (v->>'id')::uuid from result where k='publication'),(select v->>'discovery_code' from result where k='publication'));
  if not (r->>'ok')::boolean then raise exception 'Claim failed'; end if;
  r:=public.claim_treasure((select (v->>'id')::uuid from result where k='publication'),(select v->>'discovery_code' from result where k='publication'));
  if (r->>'ok')::boolean then raise exception 'Duplicate claim accepted'; end if;
end $$;
select set_config('request.jwt.claim.sub','96100000-0000-4000-8000-000000000001',true);
do $$ begin
  perform public.review_indoor_place((select (v->>'id')::uuid from result where k='request'),true);
  if not exists(select 1 from public.buildings b join public.building_floors f on f.building_id=b.id
    where b.campus_id='10000000-0000-4000-8000-000000000003' and b.name='Fictional review' and f.label='Mezzanine')
    then raise exception 'Approval missing'; end if;
end $$;
select set_config('request.jwt.claim.sub','96100000-0000-4000-8000-000000000003',true);
do $$ begin
  if public.preview_treasure_zone('10000000-0000-4000-8000-000000000003',0,0,30)->>'error' is null then raise exception 'Unauthorized preview'; end if;
exception when raise_exception then if sqlerrm<>'Not authorized' then raise; end if; end $$;
reset role;
do $$ begin
  if exists(select 1 from public.buildings where campus_id='10000000-0000-4000-8000-000000000002' and name='Fictional review')
    then raise exception 'Real campus changed'; end if;
end $$;
rollback;
