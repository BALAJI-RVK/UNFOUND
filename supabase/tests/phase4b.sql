-- Operator-only rollback test. Never use real accounts or campus records.
begin;
insert into auth.users(id,email,email_confirmed_at) values
 ('70000000-0000-4000-8000-000000000001','fixture-image@example.invalid',now());
insert into public.universities(id,name) values
  ('71000000-0000-4000-8000-000000000001','Fictional quota university');
insert into public.campuses(id,university_id,name) values
  ('72000000-0000-4000-8000-000000000001','71000000-0000-4000-8000-000000000001','Fictional quota campus');
insert into public.memberships(user_id,campus_id,status,verified_at) values
  ('70000000-0000-4000-8000-000000000001','72000000-0000-4000-8000-000000000001','verified',now());
insert into unfound_private.image_uploads(owner_id,bucket,object_key,reserved_bytes)
select '70000000-0000-4000-8000-000000000001','treasure-photos',gen_random_uuid()::text,150000
from generate_series(1,66);
do $$ begin
  if has_table_privilege('authenticated','unfound_private.image_uploads','select') or
    has_function_privilege('authenticated','public.finish_image_upload(uuid,uuid,integer,integer,integer,text)','execute') or
    has_function_privilege('authenticated','public.authorize_image_read(uuid,uuid)','execute') or
    has_function_privilege('anon','public.reserve_image_upload(text)','execute') then
    raise exception 'Unexpected image privilege';
  end if;
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub','70000000-0000-4000-8000-000000000001',true);
do $$ declare i integer; begin
  if public.reserve_image_upload('treasure-photos') is not null then raise exception 'Quota exceeded'; end if;
  if public.reserve_image_upload('avatars') is null then raise exception 'Valid reservation denied'; end if;
  for i in 1..8 loop
    perform public.reserve_image_upload('treasure-photos');
  end loop;
  if public.reserve_image_upload('avatars') is not null then raise exception 'Rate limit missing'; end if;
  begin
    perform public.set_profile_avatar('73000000-0000-4000-8000-000000000001');
    raise exception 'Unowned avatar accepted';
  exception when raise_exception then if sqlerrm <> 'Not authorized' then raise; end if; end;
end $$;
reset role;
-- Exercise the global cap with fictional reservations in this transaction.
delete from unfound_private.image_uploads where owner_id='70000000-0000-4000-8000-000000000001';
delete from unfound_private.rate_windows where user_id='70000000-0000-4000-8000-000000000001';
insert into auth.users(id) values ('70000000-0000-4000-8000-000000000002');
insert into unfound_private.image_uploads(owner_id,bucket,object_key,reserved_bytes)
select '70000000-0000-4000-8000-000000000002','treasure-photos',gen_random_uuid()::text,150000
from generate_series(1,greatest(0,floor((500000000-
  (select coalesce(sum(reserved_bytes),0) from unfound_private.image_uploads)-30000)/150000.0)::integer));
insert into unfound_private.image_uploads(owner_id,bucket,object_key,reserved_bytes)
select '70000000-0000-4000-8000-000000000002','avatars',gen_random_uuid()::text,30000
from generate_series(1,greatest(0,floor((500000000-
  (select coalesce(sum(reserved_bytes),0) from unfound_private.image_uploads)-30000)/30000.0)::integer));
set local role authenticated;
select set_config('request.jwt.claim.sub','70000000-0000-4000-8000-000000000001',true);
do $$ begin
  if public.reserve_image_upload('avatars') is null then raise exception 'Remaining quota unavailable'; end if;
  if public.reserve_image_upload('treasure-photos') is not null then raise exception 'Global quota exceeded'; end if;
end $$;
reset role;
rollback;
