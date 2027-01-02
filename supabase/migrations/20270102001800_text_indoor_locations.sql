create or replace function public.publish_treasure(p_campus uuid, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); tid uuid; code text; center extensions.geography; point extensions.geography;
  radius integer; building uuid; floor_id uuid; photo uuid; mode text; clues jsonb; expiry timestamptz;
begin
  if uid is null or not unfound_private.is_member(p_campus) then raise exception 'Not authorized'; end if;
  if not unfound_private.consume_rate('publish',10,3600) then raise exception 'Publication limit reached'; end if;
  -- Serialize creation across campuses for the same user.
  perform 1 from public.memberships where user_id=uid and campus_id=p_campus for update;
  perform 1 from public.profiles where user_id=uid for update;
  if not unfound_private.is_member(p_campus) then raise exception 'Not authorized'; end if;
  if not exists(select 1 from public.campuses where id=p_campus and boundary_status='approved' and placement_policy_approved) then
    raise exception 'Campus placement policy is not approved';
  end if;
  if (select count(*) from public.treasures where creator_id=uid and state='active' and expires_at>now()) >= 3 then
    raise exception 'Active treasure limit reached';
  end if;
  if not coalesce((p_data->>'safe_placement_confirmed')::boolean,false) then raise exception 'Safe placement confirmation required'; end if;
  mode := p_data->>'placement_type';
  expiry := (p_data->>'expires_at')::timestamptz;
  if expiry is null or expiry <= now() or expiry > now()+interval '90 days' then raise exception 'Invalid expiry'; end if;
  if mode='outdoor' then
    if (p_data->>'zone_lon')::float8 not between -180 and 180 or (p_data->>'zone_lat')::float8 not between -90 and 90
      or (p_data->>'point_lon')::float8 not between -180 and 180 or (p_data->>'point_lat')::float8 not between -90 and 90 then
      raise exception 'Invalid coordinates';
    end if;
    center := extensions.st_setsrid(extensions.st_makepoint((p_data->>'zone_lon')::float8,(p_data->>'zone_lat')::float8),4326)::extensions.geography;
    point := extensions.st_setsrid(extensions.st_makepoint((p_data->>'point_lon')::float8,(p_data->>'point_lat')::float8),4326)::extensions.geography;
    radius := (p_data->>'radius')::integer;
    if not unfound_private.valid_zone(p_campus,center,radius,point) then raise exception 'Invalid or unapproved placement'; end if;
    -- Identical centers would disclose the private point.
    if extensions.st_dwithin(center,point,1) then raise exception 'Choose an independent public search center'; end if;
  elsif mode='indoor' then
    building := (p_data->>'building_id')::uuid; floor_id := (p_data->>'floor_id')::uuid;
    if not exists(select 1 from public.buildings b join public.building_floors f on f.building_id=b.id
      where b.id=building and b.campus_id=p_campus and f.id=floor_id
        and ((b.approved and f.approved) or (lower(b.name)=lower(btrim(p_data->>'building_name'))
          and lower(f.label)=lower(btrim(p_data->>'floor_label'))))) then
      raise exception 'Unapproved indoor location';
    end if;
  else raise exception 'Invalid placement type'; end if;
  photo := (p_data->>'photo_id')::uuid;
  if photo is not null and not exists(select 1 from unfound_private.assets where id=photo and owner_id=uid
      and bucket='treasure-photos' and validated_at is not null) then raise exception 'Invalid photo'; end if;
  clues := p_data->'clues';
  if jsonb_typeof(clues) is distinct from 'array' then raise exception 'Clues required'; end if;
  if jsonb_array_length(clues) not between 1 and 5 then raise exception 'Invalid clue count'; end if;
  insert into public.treasures(campus_id,creator_id,title,description,category,difficulty,anonymous,placement_type,
      zone_center,zone_radius,building_id,floor_id,photo_id,requires_confirmation,expires_at)
    values(p_campus,uid,p_data->>'title',p_data->>'description',p_data->>'category',p_data->>'difficulty',
      coalesce((p_data->>'anonymous')::boolean,false),mode,center,radius,building,floor_id,photo,
      coalesce((p_data->>'requires_confirmation')::boolean,false),expiry) returning id into tid;
  insert into public.treasure_clues(treasure_id,ordinal,clue)
    select tid, ordinality::integer, value from jsonb_array_elements_text(clues) with ordinality;
  insert into unfound_private.placements(treasure_id,exact_point,room_hint)
    values(tid,point,case when mode='indoor' then nullif(p_data->>'room_hint','') end);
  code := upper(encode(extensions.gen_random_bytes(16),'hex'));
  insert into unfound_private.codes values(tid,extensions.digest(code,'sha256'));
  return jsonb_build_object('id',tid,'discovery_code',code);
end $$;

-- Preserve claims from older installed clients during the frontend rollout.
create or replace function public.publish_treasure_once(p_campus uuid,p_request uuid,p_data jsonb)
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
    area:=nullif(btrim(data->>'indoor_area'),''); location_description:=nullif(btrim(regexp_replace(data->>'indoor_description','[[:space:]]+',' ','g')),'');
    if jsonb_typeof(data->'building_name') is distinct from 'string'
      or jsonb_typeof(data->'floor_label') is distinct from 'string'
      or building is null or char_length(building) not between 2 and 100
      or floor_name is null or char_length(floor_name) not between 1 and 60
      or building ~ '[[:cntrl:]]' or floor_name ~ '[[:cntrl:]]'
      or char_length(area)>100 or char_length(location_description)>300
      or coalesce(area,'') ~ '[[:cntrl:]]' or coalesce(location_description,'') ~ '[[:cntrl:]]' then
      raise exception 'Invalid indoor location'; end if;
    if not exists(select 1 from public.campuses where id=p_campus
      and boundary_status='approved' and placement_policy_approved) then
      raise exception 'Campus placement policy is not approved'; end if;
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_campus::text,0));
    select id into b from public.buildings where campus_id=p_campus and lower(btrim(name))=lower(building) order by approved desc,id limit 1;
    if b is not null then
      select id into f from public.building_floors where building_id=b and lower(btrim(label))=lower(floor_name) order by approved desc,id limit 1;
    end if;
    -- Directory flags remain false for new real names. Only the lab has fictional entries.
    if b is null then
      insert into public.buildings(campus_id,name,approved)
        select p_campus,building,is_owner_lab from public.campuses where id=p_campus returning id into b;
    end if;
    if f is null then
      insert into public.building_floors(building_id,label,approved)
        select b,floor_name,is_owner_lab from public.campuses where id=p_campus returning id into f;
    end if;
    data:=data||jsonb_build_object('building_id',b,'floor_id',f,'room_hint',area);
  end if;
  result:=public.publish_treasure_once_location_legacy(p_campus,p_request,data);
  tid:=(result->>'id')::uuid;
  if not existing and data->>'placement_type'='indoor' then
    update public.treasures set indoor_area=area,indoor_description=location_description where id=tid;
  end if;
  -- Older installed clients can only enter legacy codes. Keep them functional during rollout.
  if data->>'discovery_code_version'='2' then
    code:=unfound_private.new_discovery_code();
    update unfound_private.codes set verifier=unfound_private.code_verifier(code),scheme='hmac-sha256' where treasure_id=tid;
  else
    code:=result->>'discovery_code';
    update unfound_private.codes set verifier=extensions.digest(code,'sha256'),scheme='sha256' where treasure_id=tid;
  end if;
  return jsonb_build_object('id',tid,'discovery_code',code);
end $$;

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
  left join public.buildings b on b.id=t.building_id and b.campus_id=t.campus_id
  left join public.building_floors f on f.id=t.floor_id
  left join unfound_private.building_map_locations l on l.building_id=b.id and b.approved
  where t.id=p_id
$$;

-- Only administrators can see unverified names for directory maintenance.
create function public.directory_candidates(p_campus uuid)
returns table(id uuid,name text) language sql stable security definer set search_path='' as $$
  select b.id,b.name from public.buildings b where b.campus_id=p_campus
    and unfound_private.is_admin(p_campus) order by b.name
$$;
revoke all on function public.directory_candidates(uuid) from public,anon,authenticated;
grant execute on function public.directory_candidates(uuid) to authenticated;

create or replace function public.associate_building_location(p_campus uuid,p_building uuid,p_lon float8,p_lat float8,p_source text)
returns void language plpgsql security definer set search_path='' as $$
declare pt extensions.geography;
begin
  if not unfound_private.is_admin(p_campus) or p_lon is null or p_lat is null
    or not(p_lon between -180 and 180 and p_lat between -90 and 90)
    or p_source is null or char_length(btrim(p_source)) not between 3 and 500
    or p_source ~ '[[:cntrl:]]' then raise exception 'Not authorized'; end if;
  pt:=extensions.st_setsrid(extensions.st_makepoint(p_lon,p_lat),4326)::extensions.geography;
  if not exists(select 1 from public.buildings b join public.campuses c on c.id=b.campus_id
    where b.id=p_building and b.campus_id=p_campus and c.boundary_status='approved'
      and extensions.st_covers(c.boundary,pt::extensions.geometry)) then raise exception 'Invalid building location'; end if;
  update public.buildings set approved=true where id=p_building and campus_id=p_campus;
  insert into unfound_private.building_map_locations(building_id,position,source,verified_at)
    values(p_building,pt,btrim(p_source),now())
    on conflict(building_id) do update set position=excluded.position,source=excluded.source,verified_at=excluded.verified_at;
end $$;
revoke all on function public.associate_building_location(uuid,uuid,float8,float8,text) from public,anon,authenticated;
grant execute on function public.associate_building_location(uuid,uuid,float8,float8,text) to authenticated;
