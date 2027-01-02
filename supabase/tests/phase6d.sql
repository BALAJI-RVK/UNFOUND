-- Fictional, transaction-scoped identities and buildings only.
begin;
insert into auth.users(id,email,email_confirmed_at) select id,id::text||'@example.invalid',now() from (values
 ('96300000-0000-4000-8000-000000000001'::uuid),('96300000-0000-4000-8000-000000000002'::uuid)) v(id);
insert into unfound_private.lab_test_identities values
 ('96300000-0000-4000-8000-000000000001',now()+interval '1 hour'),
 ('96300000-0000-4000-8000-000000000002',now()+interval '1 hour');
insert into unfound_private.owner_lab_access(user_id) values
 ('96300000-0000-4000-8000-000000000001'),('96300000-0000-4000-8000-000000000002');
insert into public.memberships(user_id,campus_id,status,verified_at)
 select user_id,'10000000-0000-4000-8000-000000000003','verified',now() from unfound_private.lab_test_identities
 where user_id in ('96300000-0000-4000-8000-000000000001','96300000-0000-4000-8000-000000000002');
insert into unfound_private.campus_roles(user_id,campus_id,role)
 values('96300000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000003','admin');
create temporary table result(id uuid);
grant select,insert on result to authenticated;
set local role authenticated;
select set_config('request.jwt.claim.sub','96300000-0000-4000-8000-000000000001',true);
do $$ declare b uuid; begin
  b:=public.create_owner_lab_building('Fictional transaction annex',0,0);
  insert into result values(b);
  begin perform public.create_owner_lab_building('Fictional transaction annex',0,0);
    raise exception 'Duplicate accepted'; exception when raise_exception then if sqlerrm<>'Building already exists' then raise; end if; end;
  begin perform public.create_owner_lab_building('Fictional outside',1,1);
    raise exception 'Outside location accepted'; exception when raise_exception then if sqlerrm<>'Outside test lab' then raise; end if; end;
  if (public.campus_access('10000000-0000-4000-8000-000000000002')->>'member')::boolean then raise exception 'Lab identity escaped'; end if;
end $$;
select set_config('request.jwt.claim.sub','96300000-0000-4000-8000-000000000002',true);
do $$ begin
  begin perform public.create_owner_lab_building('Fictional unauthorized',0,0);
    raise exception 'Student created building'; exception when raise_exception then if sqlerrm<>'Not authorized' then raise; end if; end;
end $$;
reset role;
do $$ begin
  if (select count(*) from public.building_floors where building_id=(select id from result) and approved)<>13
    or not exists(select 1 from unfound_private.building_map_locations where building_id=(select id from result))
    then raise exception 'Building geometry or floors missing'; end if;
  if has_function_privilege('anon','public.create_owner_lab_building(text,float8,float8)','execute')
    then raise exception 'Anonymous execution granted'; end if;
end $$;
rollback;
