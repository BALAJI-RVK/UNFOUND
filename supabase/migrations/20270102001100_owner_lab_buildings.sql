-- Only the existing owner administrator may add synthetic, positioned lab buildings.
create function public.create_owner_lab_building(p_name text,p_lon float8,p_lat float8)
returns uuid language plpgsql security definer set search_path = '' as $$
declare lab constant uuid:='10000000-0000-4000-8000-000000000003';
  n text:=btrim(p_name); pt extensions.geography; b uuid;
begin
  if not unfound_private.is_admin(lab) then raise exception 'Not authorized'; end if;
  if n is null or char_length(n) not between 2 and 100 or n ~ '[[:cntrl:]]'
    or p_lon is null or p_lat is null or not (p_lon between -180 and 180 and p_lat between -90 and 90)
    then raise exception 'Invalid building'; end if;
  pt:=extensions.st_setsrid(extensions.st_makepoint(p_lon,p_lat),4326)::extensions.geography;
  if not exists(select 1 from public.campuses c join unfound_private.approved_areas a on a.campus_id=c.id
    where c.id=lab and c.is_owner_lab and extensions.st_covers(c.boundary,pt::extensions.geometry)
      and extensions.st_covers(a.boundary,pt::extensions.geometry)) then raise exception 'Outside test lab'; end if;
  if not unfound_private.consume_rate('lab:building',20,3600) then raise exception 'Building limit reached'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(lab::text,0));
  if exists(select 1 from public.buildings where campus_id=lab and lower(name)=lower(n)) then raise exception 'Building already exists'; end if;
  if (select count(*) from public.buildings where campus_id=lab)>=50 then raise exception 'Building limit reached'; end if;
  insert into public.buildings(campus_id,name,approved) values(lab,n,true) returning id into b;
  insert into unfound_private.building_map_locations(building_id,position,source,verified_at)
    values(b,pt,'Owner-selected synthetic test location',now());
  insert into public.building_floors(building_id,label,approved)
    select b,case when i=0 then 'Ground' else 'Floor '||i end,true from generate_series(0,12) i;
  return b;
end $$;
revoke all on function public.create_owner_lab_building(text,float8,float8) from public,anon,authenticated;
grant execute on function public.create_owner_lab_building(text,float8,float8) to authenticated;
