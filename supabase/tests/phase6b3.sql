-- All identities, temporary home memberships and test records are invisible
-- outside this transaction and are rolled back. Real campus data is untouched.
begin;
insert into auth.users(id,email,email_confirmed_at)
select id,id::text||'@example.invalid',now() from (values
  ('91000000-0000-4000-8000-000000000001'::uuid),
  ('91000000-0000-4000-8000-000000000002'::uuid),
  ('91000000-0000-4000-8000-000000000003'::uuid)) x(id);
insert into public.memberships(user_id,campus_id,status,verified_at) values
 ('91000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002','verified',now()),
 ('91000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002','verified',now());
insert into unfound_private.campus_roles(user_id,campus_id,role)
values ('91000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002','admin');
-- Metadata-only fixture; no Storage object is uploaded by this SQL test.
insert into unfound_private.image_uploads(id,owner_id,bucket,object_key,state,reserved_bytes)
values ('93000000-0000-4000-8000-000000000001','91000000-0000-4000-8000-000000000001','treasure-photos',
  '91000000-0000-4000-8000-000000000001/93000000-0000-4000-8000-000000000001','ready',150000);
insert into unfound_private.assets(id,owner_id,bucket,object_key,bytes,width,height,validated_at)
values ('93000000-0000-4000-8000-000000000001','91000000-0000-4000-8000-000000000001','treasure-photos',
  '91000000-0000-4000-8000-000000000001/93000000-0000-4000-8000-000000000001',1000,100,100,now());
create temporary table lab_result(k text primary key,v jsonb);
grant select,insert on lab_result to authenticated;
set local role authenticated;
select set_config('request.jwt.claim.sub','91000000-0000-4000-8000-000000000003',true);
do $$ begin
  if exists(select 1 from public.available_campuses() where id='10000000-0000-4000-8000-000000000003')
    then raise exception 'Lab visible to outsider'; end if;
  begin perform public.owner_lab_inventory(); raise exception 'Outsider saw inventory';
  exception when raise_exception then if sqlerrm <> 'Not authorized' then raise; end if; end;
  begin perform public.enter_owner_lab(); raise exception 'Outsider entered lab';
  exception when insufficient_privilege then null; when raise_exception then
    if sqlerrm <> 'Not authorized' then raise; end if; end;
end $$;
select set_config('request.jwt.claim.sub','91000000-0000-4000-8000-000000000001',true);
do $$ declare result jsonb; begin
  perform public.enter_owner_lab();
  perform public.set_owner_lab_participant('91000000-0000-4000-8000-000000000002@example.invalid',true);
  result := public.publish_treasure_once('10000000-0000-4000-8000-000000000003',
    '92000000-0000-4000-8000-000000000001',jsonb_build_object(
      'title','Fictional lab letter','description','A fictional test letter for the lab.',
      'category','Letters','difficulty','Easy','anonymous',true,'placement_type','outdoor',
      'photo_id','93000000-0000-4000-8000-000000000001',
      'zone_preview_id',public.preview_treasure_zone('10000000-0000-4000-8000-000000000003',0.0001,0,30)->>'id',
      'expires_at',now()+interval '7 days','safe_placement_confirmed',true,'clues',jsonb_build_array('Fictional path')));
  insert into lab_result values('publication',result);
  if not exists(select 1 from public.owner_lab_inventory() x where x->>'id'=result->>'id')
    then raise exception 'Admin inventory missing'; end if;
  if public.campus_access('10000000-0000-4000-8000-000000000002')->>'can_publish' <> 'false'
    then raise exception 'Real campus publication enabled'; end if;
  begin
    perform public.publish_treasure('10000000-0000-4000-8000-000000000002','{}');
    raise exception 'Real campus publish allowed';
  exception when insufficient_privilege then null; when raise_exception then
    if sqlerrm not in ('Campus placement policy is not approved','Invalid expiry') then raise; end if;
  end;
end $$;
select set_config('request.jwt.claim.sub','91000000-0000-4000-8000-000000000002',true);
do $$ declare result jsonb; begin
  if not (public.campus_access('10000000-0000-4000-8000-000000000003')->>'member')::boolean
    or (public.campus_access('10000000-0000-4000-8000-000000000003')->>'admin')::boolean
    then raise exception 'Incorrect participant authorization'; end if;
  result := public.claim_treasure((select (v->>'id')::uuid from lab_result where k='publication'),
    (select v->>'discovery_code' from lab_result where k='publication'));
  if not (result->>'ok')::boolean then raise exception 'Claim failed'; end if;
  if not exists(select 1 from public.campus_collection_page('10000000-0000-4000-8000-000000000003','mine',0,50) x
    where x->>'id'=(select v->>'id' from lab_result where k='publication')) then raise exception 'Archive missing'; end if;
  result := public.claim_treasure((select (v->>'id')::uuid from lab_result where k='publication'),
    (select v->>'discovery_code' from lab_result where k='publication'));
  if (result->>'ok')::boolean then raise exception 'Duplicate claim accepted'; end if;
  begin perform public.prepare_owner_lab_cleanup((select (v->>'id')::uuid from lab_result where k='publication'));
    raise exception 'Participant cleanup accepted';
  exception when raise_exception then if sqlerrm <> 'Not authorized' then raise; end if; end;
end $$;
select set_config('request.jwt.claim.sub','91000000-0000-4000-8000-000000000003',true);
do $$ begin
  if exists(select 1 from public.explore_treasures('10000000-0000-4000-8000-000000000003'))
    or public.campus_treasure_detail('10000000-0000-4000-8000-000000000003',
      (select (v->>'id')::uuid from lab_result where k='publication')) is not null
    then raise exception 'Lab data leaked'; end if;
end $$;
select set_config('request.jwt.claim.sub','91000000-0000-4000-8000-000000000001',true);
do $$ declare ids uuid[]; begin
  ids := public.prepare_owner_lab_cleanup((select (v->>'id')::uuid from lab_result where k='publication'));
  if ids is distinct from array['93000000-0000-4000-8000-000000000001'::uuid]
    then raise exception 'Image cleanup was not queued'; end if;
  perform public.set_owner_lab_participant('91000000-0000-4000-8000-000000000002@example.invalid',false);
end $$;
select set_config('request.jwt.claim.sub','91000000-0000-4000-8000-000000000002',true);
do $$ begin
  if (public.campus_access('10000000-0000-4000-8000-000000000003')->>'member')::boolean
    then raise exception 'Revoked lab access remains active'; end if;
end $$;
reset role;
do $$ begin
  if exists(select 1 from unfound_private.assets where id='93000000-0000-4000-8000-000000000001')
    or not exists(select 1 from unfound_private.image_uploads where id='93000000-0000-4000-8000-000000000001' and state='cleanup')
    then raise exception 'Image cleanup metadata incorrect'; end if;
  if unfound_private.guest_eligibility('10000000-0000-4000-8000-000000000003',0,0,3,now())='inside'
    then raise exception 'Guest lab access allowed'; end if;
end $$;
rollback;
