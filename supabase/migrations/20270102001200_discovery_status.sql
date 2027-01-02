-- Safe lifecycle projections and scoped guest history. No code or claimant identity is returned.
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
