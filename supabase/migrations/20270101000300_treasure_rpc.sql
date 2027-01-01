-- Only the public zone is projected. Exact points, room hints and verifiers
-- never leave unfound_private. PostGIS geography distances are in meters.
create function unfound_private.valid_zone(p_campus uuid, p_center extensions.geography, p_radius integer,
  p_point extensions.geography) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(p_radius between 5 and 100 and p_center is not null and p_point is not null
    and extensions.st_dwithin(p_center,p_point,p_radius)
    and exists(select 1 from public.campuses c where c.id=p_campus
      and c.boundary_status='approved' and c.placement_policy_approved
      and extensions.st_covers(c.boundary,extensions.st_buffer(p_center,p_radius)::extensions.geometry)
      and exists(select 1 from unfound_private.approved_areas a where a.campus_id=c.id
        and extensions.st_covers(a.boundary,extensions.st_buffer(p_center,p_radius)::extensions.geometry))), false)
$$;
create function public.publish_treasure(p_campus uuid, p_data jsonb)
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
      where b.id=building and b.campus_id=p_campus and b.approved and f.id=floor_id and f.approved) then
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

-- Return a generic failure normally so rate counters commit on bad guesses.
create function public.claim_treasure(p_treasure uuid, p_code text, p_proof uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare t public.treasures%rowtype; v bytea; cid uuid; s text;
begin
  if auth.uid() is null then raise exception 'Not authorized'; end if;
  if not unfound_private.consume_rate('claim:global',20,3600) or
     not unfound_private.consume_rate('claim:' || p_treasure::text,5,600) then
    return jsonb_build_object('ok',false,'error','Try again later');
  end if;
  select * into t from public.treasures where id=p_treasure for update;
  if not found or not unfound_private.is_member(t.campus_id) or t.creator_id=auth.uid()
    or t.state <> 'active' or t.hidden or t.expires_at <= now() then
    return jsonb_build_object('ok',false,'error','Unable to claim treasure');
  end if;
  select verifier into v from unfound_private.codes where treasure_id=t.id;
  if p_code is null or char_length(p_code) <> 32 or v is null or
    extensions.digest(upper(p_code),'sha256') <> v then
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
create function public.confirm_claim(p_claim uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare t public.treasures%rowtype; c public.claims%rowtype;
begin
  select * into c from public.claims where id=p_claim;
  if not found then raise exception 'Not authorized'; end if;
  select * into t from public.treasures where id=c.treasure_id for update;
  if t.creator_id <> auth.uid() or auth.uid() is null or not unfound_private.is_member(t.campus_id)
    or t.state <> 'active' or t.hidden or t.expires_at <= now() then raise exception 'Not authorized'; end if;
  update public.claims set status=case when p_accept then 'confirmed' else 'rejected' end, reviewed_at=now()
    where id=p_claim and status='pending' and created_at >= now()-interval '24 hours';
  if not found then raise exception 'Claim unavailable'; end if;
  if p_accept then update public.treasures set state='claimed',updated_at=now() where id=t.id; end if;
end $$;
create function public.report_treasure(p_treasure uuid, p_reason text, p_details text default '')
returns uuid language plpgsql security definer set search_path = '' as $$
declare campus uuid; rid uuid;
begin
  select campus_id into campus from public.treasures where id=p_treasure and not hidden;
  if campus is null or not unfound_private.is_member(campus) then raise exception 'Not authorized'; end if;
  if not unfound_private.consume_rate('report',10,3600) then return null; end if;
  insert into public.reports(treasure_id,reporter_id,reason,details)
    values(p_treasure,auth.uid(),p_reason,coalesce(p_details,'')) returning id into rid;
  return rid;
end $$;
create function public.moderate_report(p_report uuid, p_action text, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare r public.reports%rowtype; campus uuid;
begin
  select * into r from public.reports where id=p_report for update;
  select campus_id into campus from public.treasures where id=r.treasure_id;
  if campus is null or not unfound_private.is_admin(campus) or r.status <> 'open'
    or p_action not in ('dismissed','removed') then raise exception 'Not authorized'; end if;
  update public.reports set status=p_action where id=p_report;
  if p_action='removed' then update public.treasures set hidden=true,updated_at=now() where id=r.treasure_id; end if;
  insert into unfound_private.moderation_actions(actor_id,campus_id,report_id,action,reason)
    values(auth.uid(),campus,p_report,p_action,p_reason);
end $$;
create function public.change_treasure_state(p_treasure uuid, p_state text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.treasures set state=p_state,updated_at=now()
    where id=p_treasure and creator_id=auth.uid() and unfound_private.is_member(campus_id)
      and state='active' and p_state in ('missing','expired');
  if not found then raise exception 'Not authorized'; end if;
end $$;
create function public.edit_treasure(p_treasure uuid, p_title text, p_description text, p_clues text[])
returns void language plpgsql security definer set search_path = '' as $$
begin
  if cardinality(p_clues) not between 1 and 5 or p_clues is null then raise exception 'Invalid clues'; end if;
  update public.treasures set title=p_title,description=p_description,updated_at=now()
    where id=p_treasure and creator_id=auth.uid() and unfound_private.is_member(campus_id)
      and state='active' and not hidden and expires_at>now();
  if not found then raise exception 'Not authorized'; end if;
  delete from public.treasure_clues where treasure_id=p_treasure;
  insert into public.treasure_clues(treasure_id,ordinal,clue)
    select p_treasure,ordinality::integer,clue from unnest(p_clues) with ordinality as x(clue,ordinality);
end $$;

-- Explicit projection omits creator IDs for all listings and private data.
create function public.explore_treasures(p_campus uuid)
returns setof jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id',t.id,'title',t.title,'description',t.description,
    'category',t.category,'difficulty',t.difficulty,'state',t.state,'expires_at',t.expires_at,
    'placement_type',t.placement_type,'zone_lon',extensions.st_x(t.zone_center::extensions.geometry),
    'zone_lat',extensions.st_y(t.zone_center::extensions.geometry),'radius',t.zone_radius,
    'building_id',t.building_id,'floor_id',t.floor_id,'photo_id',t.photo_id,
    'creator_name',case when t.anonymous then null else p.display_name end,
    'is_owner',t.creator_id=auth.uid(),
    'clues',(select jsonb_agg(c.clue order by c.ordinal) from public.treasure_clues c where c.treasure_id=t.id))
  from public.treasures t join public.profiles p on p.user_id=t.creator_id
  where t.campus_id=p_campus and unfound_private.is_member(p_campus)
    and not t.hidden and t.state='active' and t.expires_at>now()
$$;
create function public.my_treasure_history(p_campus uuid)
returns setof jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id',t.id,'title',t.title,'state',t.state,'created_at',t.created_at,
    'claim_status',c.status,'claim_id',c.id)
  from public.treasures t left join public.claims c on c.treasure_id=t.id and c.finder_id=auth.uid()
  where t.campus_id=p_campus and unfound_private.is_member(p_campus)
    and (t.creator_id=auth.uid() or c.id is not null)
$$;
create function public.moderation_queue(p_campus uuid)
returns setof jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id',r.id,'treasure_id',r.treasure_id,'reason',r.reason,
    'details',r.details,'status',r.status,'created_at',r.created_at)
  from public.reports r join public.treasures t on t.id=r.treasure_id
  where t.campus_id=p_campus and unfound_private.is_admin(p_campus)
$$;
create function public.available_campuses()
returns table(id uuid, name text, university_name text)
language sql stable security definer set search_path = '' as $$
  select c.id,c.name,u.name from public.campuses c join public.universities u on u.id=c.university_id
  where auth.uid() is not null
$$;
create function public.request_membership(p_campus uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not exists(select 1 from public.campuses where id=p_campus) then
    raise exception 'Not authorized'; end if;
  insert into public.memberships(user_id,campus_id,status) values(auth.uid(),p_campus,'pending')
    on conflict(user_id,campus_id) do nothing;
end $$;
create function public.membership_review_queue(p_campus uuid)
returns setof jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('user_id',m.user_id,'display_name',p.display_name,
    'status',m.status,'created_at',m.created_at)
  from public.memberships m join public.profiles p on p.user_id=m.user_id
  where m.campus_id=p_campus and m.status='pending' and unfound_private.is_admin(p_campus)
$$;
create function public.pending_claims(p_treasure uuid)
returns setof jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id',c.id,'proof_id',c.proof_id,'created_at',c.created_at)
  from public.claims c join public.treasures t on t.id=c.treasure_id
  where t.id=p_treasure and t.creator_id=auth.uid() and unfound_private.is_member(t.campus_id)
    and c.status='pending' and c.created_at >= now()-interval '24 hours'
$$;
revoke all on function unfound_private.valid_zone(uuid,extensions.geography,integer,extensions.geography) from public, anon, authenticated;
revoke all on function public.publish_treasure(uuid,jsonb), public.claim_treasure(uuid,text,uuid),
  public.confirm_claim(uuid,boolean), public.report_treasure(uuid,text,text),
  public.moderate_report(uuid,text,text), public.change_treasure_state(uuid,text),
  public.edit_treasure(uuid,text,text,text[]), public.explore_treasures(uuid),
  public.my_treasure_history(uuid), public.moderation_queue(uuid), public.available_campuses(),
  public.request_membership(uuid), public.pending_claims(uuid), public.membership_review_queue(uuid) from public, anon, authenticated;
grant execute on function public.publish_treasure(uuid,jsonb), public.claim_treasure(uuid,text,uuid),
  public.confirm_claim(uuid,boolean), public.report_treasure(uuid,text,text),
  public.moderate_report(uuid,text,text), public.change_treasure_state(uuid,text),
  public.edit_treasure(uuid,text,text,text[]), public.explore_treasures(uuid),
  public.my_treasure_history(uuid), public.moderation_queue(uuid), public.available_campuses(),
  public.request_membership(uuid), public.pending_claims(uuid), public.membership_review_queue(uuid) to authenticated;
