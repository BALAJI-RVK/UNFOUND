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
