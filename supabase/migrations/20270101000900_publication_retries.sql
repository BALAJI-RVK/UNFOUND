-- A retry after a lost HTTP response must not create another treasure.
create table unfound_private.publication_requests (
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  treasure_id uuid not null unique references public.treasures(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(user_id, request_id)
);
alter table unfound_private.publication_requests enable row level security;
revoke all on unfound_private.publication_requests from public, anon, authenticated;

create function public.publish_treasure_once(p_campus uuid, p_request uuid, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); tid uuid; code text; result jsonb;
begin
  if uid is null or p_request is null or not unfound_private.is_member(p_campus) then
    raise exception 'Not authorized';
  end if;
  perform 1 from public.profiles where user_id=uid for update;
  select r.treasure_id into tid from unfound_private.publication_requests r
    where r.user_id=uid and r.request_id=p_request;
  if found then
    if not exists(select 1 from public.treasures t where t.id=tid and t.campus_id=p_campus
      and t.creator_id=uid and t.state='active' and not t.hidden and t.expires_at>now())
      or exists(select 1 from public.claims c where c.treasure_id=tid and c.status in ('pending','confirmed'))
      or not unfound_private.consume_rate('publish:retry',10,3600) then
      raise exception 'Publication unavailable';
    end if;
    -- Only the hash is retained. A lost response receives a fresh code.
    perform 1 from public.treasures where id=tid for update;
    if exists(select 1 from public.claims c where c.treasure_id=tid and c.status in ('pending','confirmed')) then
      raise exception 'Publication unavailable';
    end if;
    code := upper(encode(extensions.gen_random_bytes(16),'hex'));
    update unfound_private.codes set verifier=extensions.digest(code,'sha256') where treasure_id=tid;
    return jsonb_build_object('id',tid,'discovery_code',code);
  end if;
  result := public.publish_treasure(p_campus,p_data);
  insert into unfound_private.publication_requests(user_id,request_id,treasure_id)
    values(uid,p_request,(result->>'id')::uuid);
  return result;
end $$;
revoke all on function public.publish_treasure_once(uuid,uuid,jsonb) from public, anon, authenticated;
grant execute on function public.publish_treasure_once(uuid,uuid,jsonb) to authenticated;
