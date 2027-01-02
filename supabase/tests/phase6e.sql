-- Rollback-only lifecycle and guest isolation checks. No real accounts or campus are changed.
begin;
insert into auth.users(id,email,email_confirmed_at) select id,id::text||'@example.invalid',now() from (values
 ('96500000-0000-4000-8000-000000000001'::uuid),('96500000-0000-4000-8000-000000000002'::uuid)) v(id);
insert into unfound_private.lab_test_identities values
 ('96500000-0000-4000-8000-000000000001',now()+interval '1 hour'),
 ('96500000-0000-4000-8000-000000000002',now()+interval '1 hour');
insert into unfound_private.owner_lab_access(user_id) values
 ('96500000-0000-4000-8000-000000000001'),('96500000-0000-4000-8000-000000000002');
insert into public.memberships(user_id,campus_id,status,verified_at) select user_id,
 '10000000-0000-4000-8000-000000000003','verified',now() from unfound_private.lab_test_identities
 where user_id in ('96500000-0000-4000-8000-000000000001','96500000-0000-4000-8000-000000000002');
create temporary table result(k text primary key,v jsonb);
grant select,insert on result to authenticated;
set local role authenticated;
select set_config('request.jwt.claim.sub','96500000-0000-4000-8000-000000000001',true);
do $$ declare p jsonb; begin
  p:=public.publish_treasure_once('10000000-0000-4000-8000-000000000003','96600000-0000-4000-8000-000000000001',
    jsonb_build_object('title','Fictional confirmation test','description','A fictional public hall object.',
      'category','Letters','difficulty','Easy','placement_type','indoor',
      'building_id','30000000-0000-4000-8000-000000000003','floor_id','40000000-0000-4000-8000-000000000003',
      'safe_placement_confirmed',true,'requires_confirmation',true,'expires_at',now()+interval '1 day',
      'clues',jsonb_build_array('Public hall')));
  insert into result values('publication',p);
  if (public.campus_treasure_detail('10000000-0000-4000-8000-000000000003',(p->>'id')::uuid)->>'requires_confirmation')::boolean is not true
    then raise exception 'Confirmation flag missing'; end if;
end $$;
select set_config('request.jwt.claim.sub','96500000-0000-4000-8000-000000000002',true);
do $$ declare p jsonb; r jsonb; begin
  select v into p from result where k='publication';
  r:=public.claim_treasure((p->>'id')::uuid,repeat('0',32));
  if (r->>'ok')::boolean then raise exception 'Invalid code accepted'; end if;
  r:=public.claim_treasure((p->>'id')::uuid,p->>'discovery_code');
  if not (r->>'ok')::boolean or r->>'status'<>'pending' then raise exception 'Pending claim failed'; end if;
  insert into result values('claim',r);
  r:=public.campus_treasure_detail('10000000-0000-4000-8000-000000000003',(p->>'id')::uuid);
  if r->>'my_claim_status'<>'pending' or not (r->>'has_pending_claim')::boolean
    or r ?| array['discovery_code','exact_point','finder_id','verifier'] then raise exception 'Unsafe status projection'; end if;
  r:=public.claim_treasure((p->>'id')::uuid,p->>'discovery_code');
  if (r->>'ok')::boolean then raise exception 'Duplicate claim accepted'; end if;
  begin perform public.confirm_claim((select (v->>'claim_id')::uuid from result where k='claim'),true);
    raise exception 'Finder confirmed claim'; exception when raise_exception then if sqlerrm<>'Not authorized' then raise; end if; end;
end $$;
select set_config('request.jwt.claim.sub','96500000-0000-4000-8000-000000000001',true);
do $$ begin perform public.confirm_claim((select (v->>'claim_id')::uuid from result where k='claim'),true); end $$;
select set_config('request.jwt.claim.sub','96500000-0000-4000-8000-000000000002',true);
do $$ declare r jsonb; begin
  r:=public.campus_treasure_detail('10000000-0000-4000-8000-000000000003',(select (v->>'id')::uuid from result where k='publication'));
  if r->>'state'<>'claimed' or r->>'my_claim_status'<>'confirmed' then raise exception 'Confirmation not reflected'; end if;
end $$;
reset role;
select set_config('request.jwt.claim.sub','',true);
do $$ declare r jsonb; begin
  begin
    insert into unfound_private.guest_identities(campus_id) values('10000000-0000-4000-8000-000000000003');
    raise exception 'Lab accepted guest';
  exception when raise_exception then if sqlerrm<>'Test campuses do not accept guests' then raise; end if; end;
  r:=public.guest_operation('history',repeat('d',64),repeat('c',64),'{}',gen_random_uuid());
  if r->>'error'<>'denied' then raise exception 'Invalid guest accepted'; end if;
  if has_function_privilege('authenticated','public.guest_operation(text,text,text,jsonb,uuid)','execute')
    or has_function_privilege('anon','public.guest_operation(text,text,text,jsonb,uuid)','execute')
    then raise exception 'Guest operation exposed'; end if;
end $$;
rollback;
