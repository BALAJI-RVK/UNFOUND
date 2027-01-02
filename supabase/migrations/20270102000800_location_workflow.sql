-- Public building positions require independent verification. Lab positions are fictional.
create table unfound_private.building_map_locations (
  building_id uuid primary key references public.buildings(id) on delete cascade,
  position extensions.geography(Point,4326) not null,
  source text not null check (char_length(source) between 3 and 500),
  verified_at timestamptz not null
);
alter table unfound_private.building_map_locations enable row level security;
revoke all on unfound_private.building_map_locations from public,anon,authenticated;
create index building_map_locations_spatial on unfound_private.building_map_locations using gist(position);

insert into public.buildings(id,campus_id,name,approved) values
 ('30000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000003','Fictional Studio',true),
 ('30000000-0000-4000-8000-000000000005','10000000-0000-4000-8000-000000000003','Fictional Library',true),
 ('30000000-0000-4000-8000-000000000006','10000000-0000-4000-8000-000000000003','Fictional Gallery',true);
insert into public.building_floors(building_id,label,approved)
select b.id,case when n=0 then 'Ground' else 'Floor '||n end,true
from public.buildings b cross join generate_series(0,12) n
where b.campus_id='10000000-0000-4000-8000-000000000003'
on conflict(building_id,label) do nothing;
insert into unfound_private.building_map_locations(building_id,position,source,verified_at)
values
 ('30000000-0000-4000-8000-000000000003',extensions.st_setsrid(extensions.st_makepoint(0,0.0005),4326)::extensions.geography,'Synthetic owner lab',now()),
 ('30000000-0000-4000-8000-000000000004',extensions.st_setsrid(extensions.st_makepoint(-0.001,0.0004),4326)::extensions.geography,'Synthetic owner lab',now()),
 ('30000000-0000-4000-8000-000000000005',extensions.st_setsrid(extensions.st_makepoint(0.001,0.0008),4326)::extensions.geography,'Synthetic owner lab',now()),
 ('30000000-0000-4000-8000-000000000006',extensions.st_setsrid(extensions.st_makepoint(0.0007,-0.001),4326)::extensions.geography,'Synthetic owner lab',now());

-- Extend the existing private projection for both authenticated and guest readers.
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
    'building_lon',extensions.st_x(l.position::extensions.geometry),
    'building_lat',extensions.st_y(l.position::extensions.geometry),
    'creator_name',case when t.anonymous then null else p.display_name end,
    'is_owner',t.creator_id=auth.uid(),
    'claimed_by_me',exists(select 1 from public.claims c where c.treasure_id=t.id
      and c.finder_id=auth.uid() and c.status='confirmed'),
    'clues',(select jsonb_agg(c.clue order by c.ordinal) from public.treasure_clues c where c.treasure_id=t.id))
  from public.treasures t join public.profiles p on p.user_id=t.creator_id
  left join public.buildings b on b.id=t.building_id and b.approved
  left join public.building_floors f on f.id=t.floor_id
  left join unfound_private.building_map_locations l on l.building_id=b.id
  where t.id=p_id
$$;

-- A preview is bound to the caller, campus, radius and private point. It expires
-- quickly and is never exposed through a table API.
create table unfound_private.zone_previews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  campus_id uuid not null references public.campuses(id),
  point extensions.geography(Point,4326) not null,
  center extensions.geography(Point,4326) not null,
  radius integer not null check (radius between 5 and 100),
  expires_at timestamptz not null
);
alter table unfound_private.zone_previews enable row level security;
revoke all on unfound_private.zone_previews from public,anon,authenticated;
create index zone_previews_expiry on unfound_private.zone_previews(expires_at);
create function public.preview_treasure_zone(p_campus uuid,p_lon float8,p_lat float8,p_radius integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid:=auth.uid(); pt extensions.geography; ctr extensions.geography; bytes bytea;
  angle float8; offset_m float8; token uuid; i integer;
begin
  if u is null or not unfound_private.is_member(p_campus) then raise exception 'Not authorized'; end if;
  if p_lon is null or p_lat is null or p_radius is null or not
    (p_lon between -180 and 180 and p_lat between -90 and 90 and p_radius between 5 and 100)
    then return null; end if;
  if not unfound_private.consume_rate('zone:preview',60,3600) then return null; end if;
  delete from unfound_private.zone_previews where expires_at<now();
  pt:=extensions.st_setsrid(extensions.st_makepoint(p_lon,p_lat),4326)::extensions.geography;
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
  return null;
end $$;

-- Keep the established atomic/idempotent publisher as an internal implementation.
alter function public.publish_treasure_once(uuid,uuid,jsonb) rename to publish_treasure_once_internal;
revoke all on function public.publish_treasure_once_internal(uuid,uuid,jsonb),
  public.publish_treasure(uuid,jsonb) from public,anon,authenticated;
create function public.publish_treasure_once(p_campus uuid,p_request uuid,p_data jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare z unfound_private.zone_previews%rowtype; data jsonb:=p_data; u uuid:=auth.uid();
begin
  if u is null or not unfound_private.is_member(p_campus) then raise exception 'Not authorized'; end if;
  -- A retry is resolved by the original idempotency record even after preview expiry.
  if exists(select 1 from unfound_private.publication_requests where user_id=u and request_id=p_request) then
    return public.publish_treasure_once_internal(p_campus,p_request,data);
  end if;
  if data->>'placement_type'='outdoor' then
    select * into z from unfound_private.zone_previews where id=(data->>'zone_preview_id')::uuid
      and user_id=u and campus_id=p_campus and expires_at>now() for update;
    if not found then raise exception 'Location preview expired'; end if;
    data:=data||jsonb_build_object('zone_lon',extensions.st_x(z.center::extensions.geometry),
      'zone_lat',extensions.st_y(z.center::extensions.geometry),'radius',z.radius,
      'point_lon',extensions.st_x(z.point::extensions.geometry),'point_lat',extensions.st_y(z.point::extensions.geometry));
  end if;
  return public.publish_treasure_once_internal(p_campus,p_request,data);
end $$;
revoke all on function public.preview_treasure_zone(uuid,float8,float8,integer),
  public.publish_treasure_once(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.preview_treasure_zone(uuid,float8,float8,integer),
  public.publish_treasure_once(uuid,uuid,jsonb) to authenticated;
