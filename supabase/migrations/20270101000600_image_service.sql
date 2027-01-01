-- Trusted image processing only. Existing browser Storage restrictions remain.
update storage.buckets set allowed_mime_types = array['image/webp','image/jpeg']
where id in ('treasure-photos','discovery-proofs','avatars');

create table unfound_private.image_uploads (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  bucket text not null check (bucket in ('treasure-photos','discovery-proofs','avatars')),
  object_key text not null unique,
  state text not null default 'reserved' check (state in ('reserved','ready','cleanup')),
  reserved_bytes integer not null check (reserved_bytes in (30000,150000)),
  created_at timestamptz not null default now()
);
create index image_uploads_owner on unfound_private.image_uploads(owner_id,created_at);
alter table unfound_private.image_uploads enable row level security;
revoke all on unfound_private.image_uploads from public, anon, authenticated;

-- The caller may reserve only for themselves. Return null on quota denial so
-- failed attempts commit their rate counter. Reservations count against quota.
create function public.reserve_image_upload(p_bucket text) returns jsonb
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
  n := case when p_bucket='avatars' then 30000 else 150000 end;
  if (select coalesce(sum(reserved_bytes),0) from unfound_private.image_uploads where owner_id=u) + n > 10000000 then
    return null;
  end if;
  k := u::text || '/' || v_id::text;
  insert into unfound_private.image_uploads(id,owner_id,bucket,object_key,reserved_bytes)
    values(v_id,u,p_bucket,k,n);
  return jsonb_build_object('id',v_id,'bucket',p_bucket,'key',k);
end $$;

-- Only the trusted image handler can register decoded, re-encoded content.
create function public.finish_image_upload(p_id uuid,p_user uuid,p_bytes integer,p_width integer,
  p_height integer,p_format text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare r unfound_private.image_uploads%rowtype;
begin
  select * into r from unfound_private.image_uploads where id=p_id and owner_id=p_user for update;
  if not found or r.state <> 'reserved' or r.created_at < now()-interval '15 minutes'
    or p_bytes is null or p_bytes not between 1 and r.reserved_bytes
    or p_width is null or p_width not between 1 and 1280
    or p_height is null or p_height not between 1 and 1280
    or p_format is null or p_format not in ('image/webp','image/jpeg') then return false; end if;
  insert into unfound_private.assets(id,owner_id,bucket,object_key,bytes,width,height,validated_at)
    values(r.id,r.owner_id,r.bucket,r.object_key,p_bytes,p_width,p_height,now());
  update unfound_private.image_uploads set state='ready' where id=r.id;
  return true;
end $$;

create function public.authorize_image_read(p_id uuid,p_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('bucket',a.bucket,'key',a.object_key)
  from unfound_private.assets a where a.id=p_id and a.validated_at is not null and p_user is not null
  and (a.owner_id=p_user or
    (a.bucket='treasure-photos' and exists (
      select 1 from public.treasures t join public.memberships m on m.campus_id=t.campus_id
      where t.photo_id=a.id and not t.hidden and m.user_id=p_user and m.status='verified'
        and (m.expires_at is null or m.expires_at>now()))) or
    (a.bucket='discovery-proofs' and exists (
      select 1 from public.claims c join public.treasures t on t.id=c.treasure_id
      join public.memberships m on m.campus_id=t.campus_id and m.user_id=p_user
      where c.proof_id=a.id and m.status='verified' and (m.expires_at is null or m.expires_at>now())
      and (t.creator_id=p_user or exists(select 1 from unfound_private.campus_roles r
        where r.user_id=p_user and r.campus_id=t.campus_id and r.role='admin')))))
$$;

-- Remove metadata first, under FK protection, before deleting the object.
-- A cleanup row persists until Storage confirms deletion, allowing retries.
create function public.image_cleanup_candidates(p_user uuid default null) returns setof jsonb
language plpgsql security definer set search_path = '' as $$
declare r unfound_private.image_uploads%rowtype;
begin
  for r in select * from unfound_private.image_uploads
    where (p_user is null or owner_id=p_user) and
      (state='cleanup' or state='reserved' and created_at<now()-interval '15 minutes'
      or state='ready' and created_at<now()-interval '24 hours'
        and not exists(select 1 from public.treasures t where t.photo_id=image_uploads.id)
        and not exists(select 1 from public.claims c where c.proof_id=image_uploads.id)
        and not exists(select 1 from public.profiles p where p.avatar_asset_id=image_uploads.id))
    order by created_at limit 20 for update skip locked
  loop
    if r.state='ready' then
      begin
        delete from unfound_private.assets where id=r.id;
      exception when foreign_key_violation then continue;
      end;
    end if;
    update unfound_private.image_uploads set state='cleanup' where id=r.id;
    return next jsonb_build_object('id',r.id,'bucket',r.bucket,'key',r.object_key);
  end loop;
end $$;
create function public.finish_image_cleanup(p_id uuid) returns void
language sql security definer set search_path = '' as $$
  delete from unfound_private.image_uploads where id=p_id and state='cleanup'
$$;
create function public.abandon_image_upload(p_id uuid,p_user uuid) returns boolean
language sql security definer set search_path = '' as $$
  with changed as (update unfound_private.image_uploads set state='cleanup'
    where id=p_id and owner_id=p_user and state='reserved' returning id)
  select exists(select 1 from changed)
$$;
revoke all on function public.reserve_image_upload(text) from public, anon, authenticated;
grant execute on function public.reserve_image_upload(text) to authenticated;
create function public.set_profile_avatar(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or (p_id is not null and not exists (
    select 1 from unfound_private.assets where id=p_id and owner_id=auth.uid()
      and bucket='avatars' and validated_at is not null
  )) then raise exception 'Not authorized'; end if;
  update public.profiles set avatar_asset_id=p_id where user_id=auth.uid();
end $$;
revoke all on function public.set_profile_avatar(uuid) from public, anon, authenticated;
grant execute on function public.set_profile_avatar(uuid) to authenticated;
revoke all on function public.finish_image_upload(uuid,uuid,integer,integer,integer,text),
  public.authorize_image_read(uuid,uuid),public.image_cleanup_candidates(uuid),
  public.finish_image_cleanup(uuid),public.abandon_image_upload(uuid,uuid) from public, anon, authenticated;
grant execute on function public.finish_image_upload(uuid,uuid,integer,integer,integer,text),
  public.authorize_image_read(uuid,uuid),public.image_cleanup_candidates(uuid),
  public.finish_image_cleanup(uuid),public.abandon_image_upload(uuid,uuid) to service_role;
