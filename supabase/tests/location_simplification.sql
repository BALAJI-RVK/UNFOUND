-- Rollback-only. Fictional identities and a synthetic campus are created inside this transaction.
begin;
insert into auth.users(id,email,email_confirmed_at) values
 ('96700000-0000-4000-8000-000000000001','location-creator@example.invalid',now()),
 ('96700000-0000-4000-8000-000000000002','location-finder@example.invalid',now()),
 ('96700000-0000-4000-8000-000000000003','location-reviewer@example.invalid',now());
insert into unfound_private.lab_test_identities(user_id,expires_at) values
 ('96700000-0000-4000-8000-000000000001',now()+interval '1 hour'),
 ('96700000-0000-4000-8000-000000000002',now()+interval '1 hour'),
 ('96700000-0000-4000-8000-000000000003',now()+interval '1 hour');
insert into unfound_private.owner_lab_access(user_id) select user_id from unfound_private.lab_test_identities
  where user_id::text like '96700000-%';
insert into public.memberships(user_id,campus_id,status,verified_at)
  select user_id,'10000000-0000-4000-8000-000000000003','verified',now()
  from unfound_private.lab_test_identities where user_id::text like '96700000-%';
insert into unfound_private.campus_roles(user_id,campus_id,role)
  values('96700000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000003','admin');
create temporary table location_results(k text primary key,v jsonb);
grant select,insert on location_results to authenticated;
set local role authenticated;
select set_config('request.jwt.claim.sub','96700000-0000-4000-8000-000000000001',true);
do $$ declare p jsonb; card jsonb; begin
  if public.preview_treasure_zone('10000000-0000-4000-8000-000000000003',1,1,30)->>'error'<>'outside_boundary'
    or public.preview_treasure_zone('10000000-0000-4000-8000-000000000002',1,1,30)->>'error'<>'membership_required'
    then raise exception 'Preview authorization or boundary check failed'; end if;
  if public.preview_treasure_zone('10000000-0000-4000-8000-000000000003',0.0002,-0.0002,30)->>'id' is null
    then raise exception 'Valid synthetic preview failed'; end if;
  if public.request_indoor_place('10000000-0000-4000-8000-000000000003','Fictional Reviewed Annex','Floor 4')<>'pending'
    then raise exception 'Location request failed'; end if;
  p:=public.publish_treasure_once('10000000-0000-4000-8000-000000000003','96700000-0000-4000-8000-000000000011',
    jsonb_build_object('title','Fictional text location','description','A fictional public indoor location.',
      'category','Letters','difficulty','Easy','placement_type','indoor','building_name','Fictional Unmapped Annex',
      'floor_label','Mezzanine','indoor_area','Public reading area','indoor_description','Beside the public noticeboard',
      'discovery_code_version',2,
      'safe_placement_confirmed',true,'expires_at',now()+interval '1 day','clues',jsonb_build_array('Reading area')));
  if p->>'discovery_code' !~ '^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$' then raise exception 'Invalid new code'; end if;
  insert into location_results values('publication',p);
  p:=public.publish_treasure_once('10000000-0000-4000-8000-000000000003','96700000-0000-4000-8000-000000000012',
    jsonb_build_object('title','Fictional older client','description','A fictional legacy client location.',
      'category','Letters','difficulty','Easy','placement_type','indoor',
      'building_id','30000000-0000-4000-8000-000000000003','floor_id','40000000-0000-4000-8000-000000000003',
      'safe_placement_confirmed',true,'expires_at',now()+interval '1 day','clues',jsonb_build_array('Public hall')));
  if p->>'discovery_code' !~ '^[0-9A-F]{32}$' then raise exception 'Legacy client compatibility failed'; end if;
  insert into location_results values('legacy',p);
  select v into p from location_results where k='publication';
  card:=public.campus_treasure_detail('10000000-0000-4000-8000-000000000003',(p->>'id')::uuid);
  if card->>'building_name'<>'Fictional Unmapped Annex' or card->>'floor_label'<>'Mezzanine'
    or card->>'building_lon' is not null or card->>'indoor_area'<>'Public reading area'
    or card ?| array['discovery_code','exact_point','verifier'] then raise exception 'Unsafe or incomplete projection'; end if;
  if public.request_indoor_place('10000000-0000-4000-8000-000000000003','Fictional Unmapped Annex','Mezzanine')<>'approved'
    then raise exception 'Directory did not synchronize'; end if;
end $$;
select set_config('request.jwt.claim.sub','96700000-0000-4000-8000-000000000002',true);
do $$ declare p jsonb; r jsonb; begin
  select v into p from location_results where k='publication';
  r:=public.claim_treasure((p->>'id')::uuid,'ZZZZZZZZ');
  if (r->>'ok')::boolean then raise exception 'Invalid code accepted'; end if;
  r:=public.claim_treasure((p->>'id')::uuid,lower(p->>'discovery_code'));
  if not (r->>'ok')::boolean then raise exception 'Short code rejected'; end if;
  r:=public.claim_treasure((p->>'id')::uuid,p->>'discovery_code');
  if (r->>'ok')::boolean then raise exception 'Duplicate claim accepted'; end if;
  select v into p from location_results where k='legacy';
  r:=public.claim_treasure((p->>'id')::uuid,p->>'discovery_code');
  if not (r->>'ok')::boolean then raise exception 'Legacy client claim failed'; end if;
  if public.campus_access('10000000-0000-4000-8000-000000000002')->>'can_publish'<>'false' then
    raise exception 'Lab identity accessed real campus'; end if;
end $$;
select set_config('request.jwt.claim.sub','96700000-0000-4000-8000-000000000003',true);
do $$ declare b uuid; begin
  perform public.review_indoor_place((select (r->>'id')::uuid from public.indoor_place_queue('10000000-0000-4000-8000-000000000003') r
    where r->>'building'='Fictional Reviewed Annex'),true);
  if public.request_indoor_place('10000000-0000-4000-8000-000000000003','Fictional Reviewed Annex','Floor 4')<>'approved'
    then raise exception 'Approved request did not synchronize'; end if;
  select id into b from public.buildings where campus_id='10000000-0000-4000-8000-000000000003' and name='Fictional Unmapped Annex';
  perform public.associate_building_location('10000000-0000-4000-8000-000000000003',b,0.001,0.001,'Synthetic test fixture');
end $$;
select set_config('request.jwt.claim.sub','96700000-0000-4000-8000-000000000002',true);
do $$ begin
  begin
    perform public.associate_building_location('10000000-0000-4000-8000-000000000003',
      '30000000-0000-4000-8000-000000000004',0.001,0.001,'Synthetic test fixture');
    raise exception 'Non-admin associated building';
  exception when raise_exception then if sqlerrm<>'Not authorized' then raise; end if; end;
end $$;
reset role;
-- Legacy verification remains supported, and the shared budget survives session changes.
do $$ declare tid uuid; begin
  select (v->>'id')::uuid into tid from location_results where k='publication';
  for i in 1..3 loop
    if not unfound_private.claim_budget(tid) then raise exception 'Budget exhausted early'; end if;
  end loop;
  if unfound_private.claim_budget(tid) then raise exception 'Window budget bypassed'; end if;
  update unfound_private.codes set scheme='sha256',verifier=extensions.digest(repeat('A',32),'sha256') where treasure_id=tid;
  if not unfound_private.code_matches(tid,repeat('a',32)) then raise exception 'Legacy code rejected'; end if;
  insert into unfound_private.claim_budgets values(tid,200) on conflict(treasure_id) do update set attempts=200;
  if unfound_private.claim_budget(tid) then raise exception 'Lifetime budget bypassed'; end if;
  if has_function_privilege('authenticated','unfound_private.code_verifier(text)','execute')
    or has_function_privilege('authenticated','public.publish_treasure_once_location_legacy(uuid,uuid,jsonb)','execute')
    then raise exception 'Private verifier or legacy publisher exposed'; end if;
end $$;
-- Invalid IDs also consume the authenticated caller's rate budget.
set local role authenticated;
select set_config('request.jwt.claim.sub','96700000-0000-4000-8000-000000000002',true);
do $$ declare r jsonb; begin
  for i in 1..21 loop r:=public.claim_treasure(gen_random_uuid(),'ZZZZZZZZ'); end loop;
  if r->>'error' is distinct from 'Try again later' then raise exception 'Invalid target rate limit bypassed'; end if;
end $$;
reset role;
rollback;
