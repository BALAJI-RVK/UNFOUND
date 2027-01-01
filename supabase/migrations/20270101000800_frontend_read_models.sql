-- Read-only projections for the authenticated application. Private placements,
-- code verifiers, proof IDs and non-anonymous user IDs never enter these views.
create function unfound_private.treasure_card(p_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', t.id, 'title', t.title, 'description', t.description,
    'category', t.category, 'difficulty', t.difficulty,
    'state', case when t.state='active' and t.expires_at<=now() then 'expired' else t.state end,
    'expires_at', t.expires_at, 'created_at', t.created_at, 'hidden', t.hidden,
    'placement_type', t.placement_type,
    'zone_lon', extensions.st_x(t.zone_center::extensions.geometry),
    'zone_lat', extensions.st_y(t.zone_center::extensions.geometry),
    'radius', t.zone_radius, 'building_id', t.building_id, 'floor_id', t.floor_id,
    'building_name', b.name, 'floor_label', f.label, 'photo_id', t.photo_id,
    'creator_name', case when t.anonymous then null else p.display_name end,
    'is_owner', t.creator_id=auth.uid(),
    'claimed_by_me', exists(select 1 from public.claims c where c.treasure_id=t.id
      and c.finder_id=auth.uid() and c.status='confirmed'),
    'clues', (select jsonb_agg(c.clue order by c.ordinal) from public.treasure_clues c where c.treasure_id=t.id))
  from public.treasures t join public.profiles p on p.user_id=t.creator_id
  left join public.buildings b on b.id=t.building_id
  left join public.building_floors f on f.id=t.floor_id
  where t.id=p_id
$$;

create function public.campus_access(p_campus uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'member', unfound_private.is_member(p_campus),
    'admin', unfound_private.is_admin(p_campus),
    'can_publish', unfound_private.is_member(p_campus) and exists(
      select 1 from public.campuses c where c.id=p_campus
        and c.boundary_status='approved' and c.placement_policy_approved),
    'status', (select m.status from public.memberships m
      where m.user_id=auth.uid() and m.campus_id=p_campus))
  where auth.uid() is not null
$$;

create function public.treasure_detail(p_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select unfound_private.treasure_card(t.id) from public.treasures t
  where t.id=p_id and unfound_private.is_member(t.campus_id) and (
    t.creator_id=auth.uid() or
    (not t.hidden and ((t.state='active' and t.expires_at>now()) or
      exists(select 1 from public.claims c where c.treasure_id=t.id and c.status='confirmed'))))
$$;

create function public.campus_collection(p_campus uuid)
returns setof jsonb language sql stable security definer set search_path = '' as $$
  select unfound_private.treasure_card(t.id) from public.treasures t
  where t.campus_id=p_campus and unfound_private.is_member(p_campus) and
    (t.creator_id=auth.uid() or (not t.hidden and exists(
      select 1 from public.claims c where c.treasure_id=t.id and c.status='confirmed')))
  order by t.created_at desc limit 500
$$;

revoke all on function unfound_private.treasure_card(uuid) from public, anon, authenticated;
revoke all on function public.campus_access(uuid), public.treasure_detail(uuid),
  public.campus_collection(uuid) from public, anon, authenticated;
grant execute on function public.campus_access(uuid), public.treasure_detail(uuid),
  public.campus_collection(uuid) to authenticated;
