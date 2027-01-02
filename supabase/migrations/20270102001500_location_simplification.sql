-- Placement authorization and map verification are separate. No coordinates are inferred.
alter table public.treasures add column indoor_area text
  check (indoor_area is null or (char_length(indoor_area) between 1 and 100 and indoor_area !~ '[[:cntrl:]]'));
alter table public.treasures add column indoor_description text
  check (indoor_description is null or (char_length(indoor_description) between 1 and 300 and indoor_description !~ '[[:cntrl:]]'));

create table unfound_private.discovery_key (
  singleton boolean primary key default true check(singleton),
  secret bytea not null check(octet_length(secret)=32)
);
insert into unfound_private.discovery_key values(true,extensions.gen_random_bytes(32));
create table unfound_private.claim_budgets (
  treasure_id uuid primary key references public.treasures(id) on delete cascade,
  attempts integer not null check(attempts>0)
);
alter table unfound_private.discovery_key enable row level security;
alter table unfound_private.claim_budgets enable row level security;
revoke all on unfound_private.discovery_key,unfound_private.claim_budgets from public,anon,authenticated;
alter table unfound_private.codes add column scheme text not null default 'sha256'
  check(scheme in ('sha256','hmac-sha256'));

-- 32 equally likely symbols, eight characters (40 bits). Keep the legacy SHA-256
-- verifier path for existing codes. The new verifier also requires a server key.
create function unfound_private.new_discovery_code() returns text
language plpgsql volatile security definer set search_path='' as $$
declare alphabet text:='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; bytes bytea:=extensions.gen_random_bytes(8); result text:='';
begin
  for i in 0..7 loop result:=result||substr(alphabet,(get_byte(bytes,i)%32)+1,1); end loop;
  return result;
end $$;
create function unfound_private.code_verifier(p_code text) returns bytea
language sql stable security definer set search_path='' as $$
  select extensions.hmac(convert_to(upper(p_code),'UTF8'),secret,'sha256')
  from unfound_private.discovery_key where singleton
$$;
create function unfound_private.code_matches(p_id uuid,p_code text) returns boolean
language sql stable security definer set search_path='' as $$
  select coalesce((select case
    when scheme='hmac-sha256' and upper(p_code) ~ '^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$'
      then verifier=unfound_private.code_verifier(p_code)
    when scheme='sha256' and upper(p_code) ~ '^[0-9A-F]{32}$'
      then verifier=extensions.digest(upper(p_code),'sha256')
    else false end from unfound_private.codes where treasure_id=p_id),false)
$$;
-- Shared across authenticated and guest callers. The lifetime counter survives
-- session renewal and window expiry. Only active, authorized targets are charged.
create function unfound_private.claim_budget(p_id uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare n integer;
begin
  if not unfound_private.guest_rate('claim:shared:global','all',3600,500)
    or not unfound_private.guest_rate('claim:shared:treasure',p_id::text,600,5) then return false; end if;
  insert into unfound_private.claim_budgets(treasure_id,attempts) values(p_id,1)
    on conflict(treasure_id) do update set attempts=least(unfound_private.claim_budgets.attempts+1,201)
    returning attempts into n;
  return n<=200;
end $$;
revoke all on function unfound_private.new_discovery_code(),unfound_private.code_verifier(text),
  unfound_private.code_matches(uuid,text),unfound_private.claim_budget(uuid) from public,anon,authenticated;

alter function public.publish_treasure_once(uuid,uuid,jsonb) rename to publish_treasure_once_location_legacy;
revoke all on function public.publish_treasure_once_location_legacy(uuid,uuid,jsonb) from public,anon,authenticated;
create function public.publish_treasure_once(p_campus uuid,p_request uuid,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare data jsonb:=p_data; result jsonb; tid uuid; b uuid; f uuid; code text;
  building text; floor_name text; area text; location_description text; existing boolean;
begin
  if auth.uid() is null or not unfound_private.is_member(p_campus) then raise exception 'Not authorized'; end if;
  -- Serialize retries and location directory creation within the transaction.
  perform 1 from public.profiles where user_id=auth.uid() for update;
  select exists(select 1 from unfound_private.publication_requests
    where user_id=auth.uid() and request_id=p_request) into existing;
  if not existing and data->>'placement_type'='indoor' and data ? 'building_name' then
    building:=btrim(data->>'building_name'); floor_name:=btrim(data->>'floor_label');
    area:=nullif(btrim(data->>'indoor_area'),''); location_description:=nullif(btrim(data->>'indoor_description'),'');
    if building is null or char_length(building) not between 2 and 100
      or floor_name is null or char_length(floor_name) not between 1 and 60
      or building ~ '[[:cntrl:]]' or floor_name ~ '[[:cntrl:]]'
      or char_length(area)>100 or char_length(location_description)>300
      or coalesce(area,'') ~ '[[:cntrl:]]' or coalesce(location_description,'') ~ '[[:cntrl:]]' then
      raise exception 'Invalid indoor location'; end if;
    if not exists(select 1 from public.campuses where id=p_campus
      and boundary_status='approved' and placement_policy_approved) then
      raise exception 'Campus placement policy is not approved'; end if;
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_campus::text,0));
    select id into b from public.buildings where campus_id=p_campus and approved
      and lower(btrim(name))=lower(building) order by id limit 1;
    if b is not null then
      select id into f from public.building_floors where building_id=b and approved
        and lower(btrim(label))=lower(floor_name) order by id limit 1;
    end if;
    -- The synthetic lab permits free-text locations. Real campuses require a
    -- separately approved building and floor even when no map position exists.
    if exists(select 1 from public.campuses where id=p_campus and is_owner_lab) then
      if b is null then
        insert into public.buildings(campus_id,name,approved) values(p_campus,building,true) returning id into b;
      end if;
      if f is null then
        insert into public.building_floors(building_id,label,approved) values(b,floor_name,true) returning id into f;
      end if;
    end if;
    if b is null or f is null then raise exception 'Unapproved indoor location'; end if;
    data:=data||jsonb_build_object('building_id',b,'floor_id',f,'room_hint',area);
  end if;
  result:=public.publish_treasure_once_location_legacy(p_campus,p_request,data);
  tid:=(result->>'id')::uuid;
  if not existing and data->>'placement_type'='indoor' then
    update public.treasures set indoor_area=area,indoor_description=location_description where id=tid;
  end if;
  code:=unfound_private.new_discovery_code();
  update unfound_private.codes set verifier=unfound_private.code_verifier(code),scheme='hmac-sha256' where treasure_id=tid;
  return jsonb_build_object('id',tid,'discovery_code',code);
end $$;
revoke all on function public.publish_treasure_once(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.publish_treasure_once(uuid,uuid,jsonb) to authenticated;

-- Explicit administrative verification of a previously authorized building.
create function public.associate_building_location(p_campus uuid,p_building uuid,p_lon float8,p_lat float8,p_source text)
returns void language plpgsql security definer set search_path='' as $$
declare pt extensions.geography;
begin
  if not unfound_private.is_admin(p_campus) or p_lon is null or p_lat is null
    or not(p_lon between -180 and 180 and p_lat between -90 and 90)
    or p_source is null or char_length(btrim(p_source)) not between 3 and 500
    or p_source ~ '[[:cntrl:]]' then raise exception 'Not authorized'; end if;
  pt:=extensions.st_setsrid(extensions.st_makepoint(p_lon,p_lat),4326)::extensions.geography;
  if not exists(select 1 from public.buildings b join public.campuses c on c.id=b.campus_id
    where b.id=p_building and b.campus_id=p_campus and b.approved and c.boundary_status='approved'
      and extensions.st_covers(c.boundary,pt::extensions.geometry)) then raise exception 'Invalid building location'; end if;
  insert into unfound_private.building_map_locations(building_id,position,source,verified_at)
    values(p_building,pt,btrim(p_source),now())
    on conflict(building_id) do update set position=excluded.position,source=excluded.source,verified_at=excluded.verified_at;
end $$;
revoke all on function public.associate_building_location(uuid,uuid,float8,float8,text) from public,anon,authenticated;
grant execute on function public.associate_building_location(uuid,uuid,float8,float8,text) to authenticated;

create or replace function unfound_private.treasure_card(p_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id',t.id,'title',t.title,'description',t.description,
    'category',t.category,'difficulty',t.difficulty,
    'state',case when t.state='active' and t.expires_at<=now() then 'expired' else t.state end,
    'expires_at',t.expires_at,'created_at',t.created_at,'hidden',t.hidden,
    'placement_type',t.placement_type,
    'zone_lon',extensions.st_x(t.zone_center::extensions.geometry),
    'zone_lat',extensions.st_y(t.zone_center::extensions.geometry),
    'radius',t.zone_radius,'building_id',t.building_id,'floor_id',t.floor_id,
    'building_name',b.name,'floor_label',f.label,'photo_id',t.photo_id,
    'indoor_area',t.indoor_area,'indoor_description',t.indoor_description,
    'building_lon',extensions.st_x(l.position::extensions.geometry),
    'building_lat',extensions.st_y(l.position::extensions.geometry),
    'creator_name',case when t.anonymous then null else p.display_name end,
    'is_owner',t.creator_id=auth.uid(),
    'claimed_by_me',exists(select 1 from public.claims c where c.treasure_id=t.id
      and c.finder_id=auth.uid() and c.status='confirmed'),
    'requires_confirmation',t.requires_confirmation,
    'has_pending_claim',exists(select 1 from public.claims c where c.treasure_id=t.id and c.status='pending' and c.created_at>=now()-interval '24 hours'),
    'my_claim_status',(select c.status from public.claims c where c.treasure_id=t.id and c.finder_id=auth.uid() order by c.created_at desc limit 1),
    'clues',(select jsonb_agg(c.clue order by c.ordinal) from public.treasure_clues c where c.treasure_id=t.id))
  from public.treasures t join public.profiles p on p.user_id=t.creator_id
  left join public.buildings b on b.id=t.building_id and b.approved
  left join public.building_floors f on f.id=t.floor_id
  left join unfound_private.building_map_locations l on l.building_id=b.id
  where t.id=p_id
$$;

create or replace function public.campus_access(p_campus uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'member', unfound_private.is_member(p_campus),
    'admin', unfound_private.is_admin(p_campus),
    'can_publish', unfound_private.is_member(p_campus) and not exists(
      select 1 from unfound_private.lab_test_identities x where x.user_id=auth.uid() and x.explorer_only
    ) and exists(select 1 from public.campuses c where c.id=p_campus
      and c.boundary_status='approved' and c.placement_policy_approved),
    'publish_reason',case
      when not unfound_private.is_member(p_campus) then 'membership_required'
      when exists(select 1 from unfound_private.lab_test_identities x where x.user_id=auth.uid() and x.explorer_only) then 'explorer_only'
      when not exists(select 1 from public.campuses c where c.id=p_campus and c.boundary_status='approved' and c.placement_policy_approved) then 'campus_pending'
      else 'allowed' end,
    'status', (select m.status from public.memberships m where m.user_id=auth.uid() and m.campus_id=p_campus))
  where auth.uid() is not null
$$;

create or replace function public.preview_treasure_zone(p_campus uuid,p_lon float8,p_lat float8,p_radius integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid:=auth.uid(); pt extensions.geography; ctr extensions.geography; bytes bytea;
  angle float8; offset_m float8; token uuid; i integer;
begin
  if u is null or not unfound_private.is_member(p_campus) then return jsonb_build_object('error','membership_required'); end if;
  if exists(select 1 from unfound_private.lab_test_identities where user_id=u and explorer_only) then return jsonb_build_object('error','explorer_only'); end if;
  if not exists(select 1 from public.campuses where id=p_campus and boundary_status='approved' and placement_policy_approved) then return jsonb_build_object('error','campus_pending'); end if;
  if p_lon is null or p_lat is null or p_radius is null or not
    (p_lon between -180 and 180 and p_lat between -90 and 90 and p_radius between 5 and 100)
    then return jsonb_build_object('error','invalid'); end if;
  if not unfound_private.consume_rate('zone:preview',60,3600) then return jsonb_build_object('error','rate_limited'); end if;
  delete from unfound_private.zone_previews where expires_at<now();
  pt:=extensions.st_setsrid(extensions.st_makepoint(p_lon,p_lat),4326)::extensions.geography;
  if not exists(select 1 from public.campuses where id=p_campus and extensions.st_covers(boundary,pt::extensions.geometry)) then
    return jsonb_build_object('error','outside_boundary'); end if;
  if not exists(select 1 from unfound_private.approved_areas where campus_id=p_campus and extensions.st_covers(boundary,pt::extensions.geometry)) then
    return jsonb_build_object('error','outside_approved_area'); end if;
  for i in 1..32 loop
    bytes:=extensions.gen_random_bytes(4);
    angle:=2*pi()*(get_byte(bytes,0)*256+get_byte(bytes,1))/65536.0;
    offset_m:=p_radius*(0.35+0.35*(get_byte(bytes,2)*256+get_byte(bytes,3))/65535.0);
    ctr:=extensions.st_project(pt,offset_m,angle);
    if unfound_private.valid_zone(p_campus,ctr,p_radius,pt) and not extensions.st_dwithin(ctr,pt,1) then
      insert into unfound_private.zone_previews(user_id,campus_id,point,center,radius,expires_at)
        values(u,p_campus,pt,ctr,p_radius,now()+interval '10 minutes') returning id into token;
      return jsonb_build_object('id',token,'lon',extensions.st_x(ctr::extensions.geometry),
        'lat',extensions.st_y(ctr::extensions.geometry),'radius',p_radius);
    end if;
  end loop;
  return jsonb_build_object('error','zone_unavailable');
end $$;

create or replace function public.request_indoor_place(p_campus uuid,p_building text,p_floor text)
returns text language plpgsql security definer set search_path='' as $$
declare b text:=btrim(p_building); f text:=btrim(p_floor); previous text;
begin
  if not unfound_private.is_member(p_campus) then raise exception 'Not authorized'; end if;
  if b is null or f is null or char_length(b) not between 2 and 100 or char_length(f) not between 1 and 60
    or b ~ '[[:cntrl:]]' or f ~ '[[:cntrl:]]' then return 'invalid'; end if;
  if exists(select 1 from public.buildings x join public.building_floors y on y.building_id=x.id
    where x.campus_id=p_campus and x.approved and y.approved and lower(btrim(x.name))=lower(b)
      and lower(btrim(y.label))=lower(f)) then return 'approved'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_campus::text,0));
  select status into previous from unfound_private.indoor_place_requests
    where campus_id=p_campus and lower(building_name)=lower(b) and lower(floor_label)=lower(f)
      and (status='pending' or user_id=auth.uid()) order by (status='pending') desc,created_at desc limit 1;
  if previous is not null then return previous; end if;
  if not unfound_private.consume_rate('indoor:request',10,3600) then return 'limited'; end if;
  insert into unfound_private.indoor_place_requests(campus_id,user_id,building_name,floor_label)
    values(p_campus,auth.uid(),b,f);
  return 'pending';
end $$;

create or replace function public.claim_treasure(p_treasure uuid, p_code text, p_proof uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare t public.treasures%rowtype; v bytea; cid uuid; s text;
begin
  if auth.uid() is null then raise exception 'Not authorized'; end if;
  select * into t from public.treasures where id=p_treasure for update;
  if not found or not unfound_private.is_member(t.campus_id) or t.creator_id=auth.uid()
    or t.state <> 'active' or t.hidden or t.expires_at <= now() then
    return jsonb_build_object('ok',false,'error','Unable to claim treasure');
  end if;
  if not unfound_private.consume_rate('claim:user',20,3600) or not unfound_private.claim_budget(t.id) then
    return jsonb_build_object('ok',false,'error','Try again later'); end if;
  if not unfound_private.code_matches(t.id,p_code) then
    return jsonb_build_object('ok',false,'error','Unable to claim treasure');
  end if;
  if p_proof is not null and not exists(select 1 from unfound_private.assets where id=p_proof
    and owner_id=auth.uid() and bucket='discovery-proofs' and validated_at is not null) then
    return jsonb_build_object('ok',false,'error','Unable to claim treasure');
  end if;
  update public.claims set status='rejected', reviewed_at=now()
    where treasure_id=t.id and status='pending' and created_at < now()-interval '24 hours';
  if exists(select 1 from public.claims where treasure_id=t.id and status in ('pending','confirmed')) then
    return jsonb_build_object('ok',false,'error','Unable to claim treasure');
  end if;
  s := case when t.requires_confirmation then 'pending' else 'confirmed' end;
  insert into public.claims(treasure_id,finder_id,proof_id,status) values(t.id,auth.uid(),p_proof,s) returning id into cid;
  if s='confirmed' then update public.treasures set state='claimed',updated_at=now() where id=t.id; end if;
  return jsonb_build_object('ok',true,'claim_id',cid,'status',s);
end $$;

create or replace function public.guest_operation(p_action text,p_hash text,p_network text,p_data jsonb,p_nonce uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare g unfound_private.guest_identities; t public.treasures; v bytea; cid uuid; s text;
  campus uuid; eligibility text; previous text; result jsonb; reason text; details text;
begin
  if p_hash is null or p_hash !~ '^[0-9a-f]{64}$' or p_network is null or p_network !~ '^[0-9a-f]{64}$'
    or p_action not in ('open','list','detail','image','claim','report','close','history') then
    return jsonb_build_object('error','denied'); end if;
  if not unfound_private.guest_rate('global','all',3600,10000)
    or not unfound_private.guest_rate('network:'||p_action,p_network,3600,case when p_action='open' then 120
      when p_action in ('claim','report') then 300 else 1200 end) then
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
      if not found then return jsonb_build_object('error','denied'); end if;
      insert into unfound_private.guest_nonces values(previous,p_nonce) on conflict do nothing;
      if not found then return jsonb_build_object('error','denied'); end if;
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
  if p_action='history' then
    select coalesce(jsonb_agg(entry order by created_at desc),'[]'::jsonb) into result from (
      select jsonb_build_object('id',t0.id,'title',t0.title,'status',c.status) as entry,c.created_at
      from public.claims c join public.treasures t0 on t0.id=c.treasure_id
      where c.guest_id=g.id and t0.campus_id=g.campus_id and not t0.hidden
      order by c.created_at desc limit 200) q;
    return jsonb_build_object('history',result);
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
      or not unfound_private.claim_budget(t.id) then
      return jsonb_build_object('error','limited'); end if;
    if not unfound_private.code_matches(t.id,p_data->>'code') then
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
