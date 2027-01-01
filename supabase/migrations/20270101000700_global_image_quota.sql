-- Bound total reserved and retained image storage as well as per-user usage.
-- The transaction lock serializes quota checks across different accounts.
create or replace function public.reserve_image_upload(p_bucket text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); v_id uuid := gen_random_uuid(); n integer; k text;
begin
  if u is null or p_bucket not in ('treasure-photos','discovery-proofs','avatars') or p_bucket is null then
    return null;
  end if;
  if p_bucket <> 'avatars' and not exists (
    select 1 from public.memberships m where m.user_id=u and unfound_private.is_member(m.campus_id)
  ) then return null; end if;
  if not unfound_private.consume_rate('image:upload',10,3600) then return null; end if;
  perform 1 from public.profiles where user_id=u for update;
  perform pg_catalog.pg_advisory_xact_lock(47340002);
  n := case when p_bucket='avatars' then 30000 else 150000 end;
  if (select coalesce(sum(reserved_bytes),0) from unfound_private.image_uploads where owner_id=u) + n > 10000000
    or (select coalesce(sum(reserved_bytes),0) from unfound_private.image_uploads) + n > 500000000 then
    return null;
  end if;
  k := u::text || '/' || v_id::text;
  insert into unfound_private.image_uploads(id,owner_id,bucket,object_key,reserved_bytes)
    values(v_id,u,p_bucket,k,n);
  return jsonb_build_object('id',v_id,'bucket',p_bucket,'key',k);
end $$;
revoke all on function public.reserve_image_upload(text) from public, anon, authenticated;
grant execute on function public.reserve_image_upload(text) to authenticated;
