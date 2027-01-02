-- A request key is scoped to its owner and bound to the exact input bytes.
create table unfound_private.image_upload_requests (
  owner_id uuid not null references auth.users(id),
  request_id uuid not null,
  digest text not null check (digest ~ '^[0-9a-f]{64}$'),
  image_id uuid not null references unfound_private.image_uploads(id) on delete cascade,
  primary key (owner_id, request_id)
);
alter table unfound_private.image_upload_requests enable row level security;
revoke all on unfound_private.image_upload_requests from public, anon, authenticated;

create function public.reserve_image_upload_once(p_bucket text, p_request uuid, p_digest text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); r record; reservation jsonb;
begin
  if u is null or p_request is null or p_digest is null or p_digest !~ '^[0-9a-f]{64}$'
     or p_bucket is null or p_bucket not in ('treasure-photos','discovery-proofs','avatars') then
    return null;
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(u::text || ':' || p_request::text, 0));
  select q.digest, i.id, i.bucket, i.object_key, i.state into r
    from unfound_private.image_upload_requests q
    join unfound_private.image_uploads i on i.id=q.image_id
    where q.owner_id=u and q.request_id=p_request;
  if found then
    if r.digest <> p_digest or r.bucket <> p_bucket then return jsonb_build_object('state','conflict'); end if;
    if not unfound_private.consume_rate('image:replay',60,3600) then return null; end if;
    return jsonb_build_object('state',case when r.state='ready' then 'ready' else 'processing' end,'id',r.id);
  end if;
  reservation := public.reserve_image_upload(p_bucket);
  if reservation is null then return null; end if;
  insert into unfound_private.image_upload_requests(owner_id,request_id,digest,image_id)
    values(u,p_request,p_digest,(reservation->>'id')::uuid);
  return reservation || jsonb_build_object('state','new');
end $$;
revoke all on function public.reserve_image_upload_once(text,uuid,text) from public, anon, authenticated;
grant execute on function public.reserve_image_upload_once(text,uuid,text) to authenticated;
