-- Restricted guest capabilities. Only the trusted Edge Function may call these RPCs.
create table unfound_private.guest_identities (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid not null references public.campuses(id),
  created_at timestamptz not null default now(),
  valid_until timestamptz not null default now() + interval '2 hours'
);
create table unfound_private.guest_sessions (
  token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  guest_id uuid not null unique references unfound_private.guest_identities(id),
  public_key jsonb not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create table unfound_private.guest_nonces (
  token_hash text not null references unfound_private.guest_sessions(token_hash) on delete cascade,
  nonce uuid not null, primary key(token_hash,nonce)
);
create index guest_sessions_expiry on unfound_private.guest_sessions(expires_at);
create table unfound_private.guest_windows (
  scope text not null, digest text not null, window_start timestamptz not null,
  attempts integer not null, primary key(scope,digest,window_start)
);
create index guest_windows_expiry on unfound_private.guest_windows(window_start);
alter table unfound_private.guest_identities enable row level security;
alter table unfound_private.guest_sessions enable row level security;
alter table unfound_private.guest_nonces enable row level security;
alter table unfound_private.guest_windows enable row level security;
revoke all on unfound_private.guest_identities,unfound_private.guest_sessions,unfound_private.guest_nonces,unfound_private.guest_windows
  from public,anon,authenticated;

alter table public.claims alter column finder_id drop not null;
alter table public.claims add column guest_id uuid references unfound_private.guest_identities(id);
alter table public.claims add constraint claim_one_identity check ((finder_id is null) <> (guest_id is null));
create index claims_guest_created on public.claims(guest_id,created_at desc) where guest_id is not null;
alter table public.reports alter column reporter_id drop not null;
alter table public.reports add column guest_id uuid references unfound_private.guest_identities(id);
alter table public.reports add constraint report_one_identity check ((reporter_id is null) <> (guest_id is null));
create unique index one_guest_open_report on public.reports(treasure_id,guest_id)
  where status='open' and guest_id is not null;

create function unfound_private.guest_rate(p_scope text,p_digest text,p_seconds integer,p_limit integer)
returns boolean language plpgsql security definer set search_path = '' as $$
declare n integer; w timestamptz;
begin
  w := to_timestamp(floor(extract(epoch from now())/p_seconds)*p_seconds);
  insert into unfound_private.guest_windows(scope,digest,window_start,attempts) values(p_scope,p_digest,w,1)
    on conflict(scope,digest,window_start) do update set attempts=least(unfound_private.guest_windows.attempts+1,1000000)
    returning attempts into n;
  return n<=p_limit;
end $$;

-- A location fix is evaluated in memory. No coordinates are retained.
create function unfound_private.guest_eligibility(p_campus uuid,p_lon float8,p_lat float8,p_accuracy float8,p_observed timestamptz)
returns text language plpgsql stable security definer set search_path = '' as $$
declare b extensions.geometry; p extensions.geography;
begin
  if p_lon is null or p_lat is null or p_accuracy is null or p_observed is null
    or not (p_lon between -180 and 180 and p_lat between -90 and 90 and p_accuracy between 0 and 1000)
    or p_observed < now()-interval '30 seconds' or p_observed > now()+interval '5 seconds' then return 'uncertain'; end if;
  select boundary into b from public.campuses where id=p_campus and boundary_status='approved';
  if b is null or p_accuracy>100 then return 'uncertain'; end if;
  p := extensions.st_setsrid(extensions.st_makepoint(p_lon,p_lat),4326)::extensions.geography;
  if extensions.st_covers(b,extensions.st_buffer(p,greatest(p_accuracy,1))::extensions.geometry) then return 'inside'; end if;
  if not extensions.st_dwithin(b::extensions.geography,p,greatest(p_accuracy,1)) then return 'outside'; end if;
  return 'uncertain';
end $$;

-- All actions require an independent network digest supplied by the trusted handler.
-- Return denials normally so rate counters survive failed attempts.
create function public.guest_public_key(p_hash text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select s.public_key from unfound_private.guest_sessions s join unfound_private.guest_identities i on i.id=s.guest_id
    where s.token_hash=p_hash and s.expires_at>now() and i.valid_until>now()
$$;

-- Charge malformed, unsigned and expired attempts before key lookup as well.
create function public.access_gateway_rate(p_network text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if p_network is null or p_network !~ '^[0-9a-f]{64}$' then return false; end if;
  return unfound_private.guest_rate('gateway:global','all',3600,20000)
    and unfound_private.guest_rate('gateway:network',p_network,3600,4000);
end $$;

create function public.guest_operation(p_action text,p_hash text,p_network text,p_data jsonb,p_nonce uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare g unfound_private.guest_identities; t public.treasures; v bytea; cid uuid; s text;
  campus uuid; eligibility text; previous text; result jsonb; reason text; details text;
begin
  if p_hash is null or p_hash !~ '^[0-9a-f]{64}$' or p_network is null or p_network !~ '^[0-9a-f]{64}$'
    or p_action not in ('open','list','detail','image','claim','report','close') then
    return jsonb_build_object('error','denied'); end if;
  if not unfound_private.guest_rate('global','all',3600,10000)
    or not unfound_private.guest_rate('network:'||p_action,p_network,3600,case when p_action='open' then 120
      when p_action in ('claim','report') then 60 else 1200 end) then
    return jsonb_build_object('error','limited'); end if;
  delete from unfound_private.guest_windows where window_start<now()-interval '2 days';
  if p_action='open' then
    if not unfound_private.guest_rate('open:global','all',3600,600) then return jsonb_build_object('error','limited'); end if;
    begin
      campus := (p_data->>'campus')::uuid;
      eligibility := unfound_private.guest_eligibility(campus,(p_data->>'lon')::float8,(p_data->>'lat')::float8,
        (p_data->>'accuracy')::float8,(p_data->>'observed')::timestamptz);
    exception when others then return jsonb_build_object('error','invalid'); end;
    if eligibility <> 'inside' then return jsonb_build_object('eligibility',eligibility); end if;
    previous := p_data->>'previous';
    if previous is not null and previous ~ '^[0-9a-f]{64}$' then
      if p_nonce is null then return jsonb_build_object('error','denied'); end if;
      select i.* into g from unfound_private.guest_identities i join unfound_private.guest_sessions s on s.guest_id=i.id
        where s.token_hash=previous and s.expires_at>now() and i.valid_until>now() and i.campus_id=campus for update of i,s;
      if found then
        insert into unfound_private.guest_nonces values(previous,p_nonce) on conflict do nothing;
        if not found then return jsonb_build_object('error','denied'); end if;
      end if;
    end if;
    if g.id is null then
      insert into unfound_private.guest_identities(campus_id) values(campus) returning * into g;
    else
      delete from unfound_private.guest_sessions where guest_id=g.id;
    end if;
    insert into unfound_private.guest_sessions(token_hash,guest_id,public_key,expires_at)
      values(p_hash,g.id,p_data->'public_key',least(now()+interval '15 minutes',g.valid_until));
    return jsonb_build_object('eligibility','inside','expires_at',least(now()+interval '15 minutes',g.valid_until));
  end if;
  select i.* into g from unfound_private.guest_identities i join unfound_private.guest_sessions s on s.guest_id=i.id
    join public.campuses c on c.id=i.campus_id
    where s.token_hash=p_hash and s.expires_at>now() and i.valid_until>now() and c.boundary_status='approved';
  if not found then return jsonb_build_object('error','denied'); end if;
  if p_nonce is null then return jsonb_build_object('error','denied'); end if;
  insert into unfound_private.guest_nonces values(p_hash,p_nonce) on conflict do nothing;
  if not found then return jsonb_build_object('error','denied'); end if;
  if p_action='close' then
    delete from unfound_private.guest_sessions where token_hash=p_hash;
    return jsonb_build_object('ok',true);
  end if;
  if p_action='list' then
    select coalesce(jsonb_agg(card order by created_at desc),'[]'::jsonb) into result from (
      select unfound_private.treasure_card(t0.id)||jsonb_build_object('is_owner',false,'claimed_by_me',exists(
        select 1 from public.claims c where c.treasure_id=t0.id and c.guest_id=g.id and c.status='confirmed')) as card,t0.created_at
      from public.treasures t0 where t0.campus_id=g.campus_id and not t0.hidden and t0.state='active' and t0.expires_at>now()
      order by t0.created_at desc limit 200) q;
    return jsonb_build_object('cards',result);
  end if;
  begin
    select * into t from public.treasures where id=(p_data->>'id')::uuid and campus_id=g.campus_id
      and not hidden and state='active' and expires_at>now() for update;
  exception when invalid_text_representation then return jsonb_build_object('error','denied'); end;
  if not found then return jsonb_build_object('error','denied'); end if;
  if p_action='detail' then
    return jsonb_build_object('card',unfound_private.treasure_card(t.id)||jsonb_build_object('is_owner',false,
      'claimed_by_me',exists(select 1 from public.claims c where c.treasure_id=t.id and c.guest_id=g.id and c.status='confirmed')));
  elsif p_action='image' then
    select jsonb_build_object('bucket',a.bucket,'key',a.object_key) into result from unfound_private.assets a
      where a.id=t.photo_id and a.bucket='treasure-photos' and a.validated_at is not null;
    return coalesce(result,jsonb_build_object('error','denied'));
  elsif p_action='claim' then
    if not unfound_private.guest_rate('claim:guest',g.id::text,3600,20)
      or not unfound_private.guest_rate('claim:treasure',t.id::text,600,30) then
      return jsonb_build_object('error','limited'); end if;
    select verifier into v from unfound_private.codes where treasure_id=t.id;
    if coalesce(char_length(p_data->>'code'),0)<>32 or v is null
      or extensions.digest(upper(p_data->>'code'),'sha256')<>v then
      return jsonb_build_object('error','claim_unavailable'); end if;
    update public.claims set status='rejected',reviewed_at=now()
      where treasure_id=t.id and status='pending' and created_at<now()-interval '24 hours';
    if exists(select 1 from public.claims where treasure_id=t.id and status in ('pending','confirmed')) then
      return jsonb_build_object('error','claim_unavailable'); end if;
    s := case when t.requires_confirmation then 'pending' else 'confirmed' end;
    insert into public.claims(treasure_id,guest_id,status) values(t.id,g.id,s) returning id into cid;
    if s='confirmed' then update public.treasures set state='claimed',updated_at=now() where id=t.id; end if;
    return jsonb_build_object('ok',true,'claim_id',cid,'status',s);
  elsif p_action='report' then
    if not unfound_private.guest_rate('report:guest',g.id::text,3600,10)
      or not unfound_private.guest_rate('report:treasure',t.id::text,3600,60) then return jsonb_build_object('error','limited'); end if;
    reason := p_data->>'reason'; details := coalesce(p_data->>'details','');
    if reason is null or reason not in ('safety','missing','privacy','abuse','other') or char_length(details)>500 then
      return jsonb_build_object('error','invalid'); end if;
    insert into public.reports(treasure_id,guest_id,reason,details) values(t.id,g.id,reason,details)
      on conflict do nothing returning id into cid;
    return jsonb_build_object('ok',true);
  end if;
  return jsonb_build_object('error','denied');
end $$;

create function public.prune_guest_access() returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from unfound_private.guest_sessions where expires_at<now()-interval '1 hour';
  delete from unfound_private.guest_identities i where valid_until<now()-interval '1 day'
    and not exists(select 1 from unfound_private.guest_sessions s where s.guest_id=i.id)
    and not exists(select 1 from public.claims c where c.guest_id=i.id)
    and not exists(select 1 from public.reports r where r.guest_id=i.id);
  delete from unfound_private.guest_windows where window_start<now()-interval '2 days';
end $$;
revoke all on function unfound_private.guest_rate(text,text,integer,integer),
  unfound_private.guest_eligibility(uuid,float8,float8,float8,timestamptz) from public,anon,authenticated;
revoke all on function public.guest_operation(text,text,text,jsonb,uuid),public.guest_public_key(text),public.prune_guest_access() from public,anon,authenticated;
grant execute on function public.guest_operation(text,text,text,jsonb,uuid),public.guest_public_key(text),public.prune_guest_access() to service_role;
revoke all on function public.access_gateway_rate(text) from public,anon,authenticated;
grant execute on function public.access_gateway_rate(text) to service_role;
