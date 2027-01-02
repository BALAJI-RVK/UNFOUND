-- A synthetic, authenticated-only campus. No real campus boundary is changed.
alter table public.campuses add column is_owner_lab boolean not null default false;
alter table public.campuses drop constraint test_campus_stays_provisional;
alter table public.campuses add constraint owner_lab_identity check (
  not is_owner_lab or (is_test_fixture and id='10000000-0000-4000-8000-000000000003'));
alter table public.campuses add constraint test_campus_stays_provisional check (
  not is_test_fixture or is_owner_lab or (boundary_status='provisional' and not placement_policy_approved));

insert into public.universities(id,name) values('20000000-0000-4000-8000-000000000003','UNFOUND fictional test institution');
insert into public.campuses(id,university_id,name,is_test_fixture,is_owner_lab,boundary,boundary_status,placement_policy_approved)
values('10000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000003',
  'Owner test lab',true,true,extensions.st_multi(extensions.st_geomfromtext(
  'POLYGON((-0.003 -0.003,0.003 -0.003,0.003 0.003,-0.003 0.003,-0.003 -0.003))',4326)),'approved',true);
insert into unfound_private.approved_areas(campus_id,boundary,approved_at)
values('10000000-0000-4000-8000-000000000003',extensions.st_multi(extensions.st_geomfromtext(
  'POLYGON((-0.0025 -0.0025,0.0025 -0.0025,0.0025 0.0025,-0.0025 0.0025,-0.0025 -0.0025))',4326)),now());
insert into public.buildings(id,campus_id,name,approved)
values('30000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000003','Fictional Lab Hall',true);
insert into public.building_floors(id,building_id,label,approved)
values('40000000-0000-4000-8000-000000000003','30000000-0000-4000-8000-000000000003','Ground',true);

create table unfound_private.owner_lab_access (
  user_id uuid primary key references auth.users(id) on delete cascade,
  granted_by uuid references auth.users(id) on delete set null,
  granted_at timestamptz not null default now(),
  revoked_at timestamptz
);
alter table unfound_private.owner_lab_access enable row level security;
revoke all on unfound_private.owner_lab_access from public,anon,authenticated;

create or replace function unfound_private.is_member(p_campus uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.memberships m join auth.users u on u.id=m.user_id
    join public.campuses c on c.id=m.campus_id
    where m.user_id=auth.uid() and m.campus_id=p_campus and m.status='verified'
      and u.email_confirmed_at is not null and (m.expires_at is null or m.expires_at>now())
      and (not c.is_owner_lab or exists(select 1 from unfound_private.owner_lab_access a
        join public.memberships home on home.user_id=a.user_id
        where a.user_id=m.user_id and a.revoked_at is null
          and home.campus_id='10000000-0000-4000-8000-000000000002' and home.status='verified'
          and (home.expires_at is null or home.expires_at>now()))))
$$;
create function unfound_private.guard_owner_lab_membership() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.campus_id='10000000-0000-4000-8000-000000000003' and new.status='verified' and not exists(
    select 1 from unfound_private.owner_lab_access where user_id=new.user_id and revoked_at is null
  ) then raise exception 'Test access requires authorization'; end if;
  return new;
end $$;
create trigger guard_owner_lab_membership before insert or update on public.memberships
  for each row execute function unfound_private.guard_owner_lab_membership();
create function unfound_private.guard_owner_lab_guest() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists(select 1 from public.campuses where id=new.campus_id and is_test_fixture) then
    raise exception 'Test campuses do not accept guests'; end if;
  return new;
end $$;
create trigger guard_owner_lab_guest before insert on unfound_private.guest_identities
  for each row execute function unfound_private.guard_owner_lab_guest();

-- Image delivery uses a trusted user ID instead of auth.uid().
create function unfound_private.member_for(p_user uuid,p_campus uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.memberships m join auth.users u on u.id=m.user_id
    join public.campuses c on c.id=m.campus_id
    where m.user_id=p_user and m.campus_id=p_campus and m.status='verified'
      and u.email_confirmed_at is not null and (m.expires_at is null or m.expires_at>now())
      and (not c.is_owner_lab or (
        exists(select 1 from unfound_private.owner_lab_access a where a.user_id=p_user and a.revoked_at is null)
        and exists(select 1 from public.memberships h where h.user_id=p_user
          and h.campus_id='10000000-0000-4000-8000-000000000002' and h.status='verified'
          and (h.expires_at is null or h.expires_at>now())))))
$$;
create or replace function public.authorize_image_read(p_id uuid,p_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('bucket',a.bucket,'key',a.object_key)
  from unfound_private.assets a where a.id=p_id and a.validated_at is not null and p_user is not null
    and (a.owner_id=p_user or
      (a.bucket='treasure-photos' and exists(select 1 from public.treasures t
        where t.photo_id=a.id and not t.hidden and unfound_private.member_for(p_user,t.campus_id))) or
      (a.bucket='discovery-proofs' and exists(select 1 from public.claims c join public.treasures t on t.id=c.treasure_id
        where c.proof_id=a.id and unfound_private.member_for(p_user,t.campus_id) and
          (t.creator_id=p_user or exists(select 1 from unfound_private.campus_roles r
            where r.user_id=p_user and r.campus_id=t.campus_id and r.role='admin')))))
$$;
create function unfound_private.guard_cross_campus_photo() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.photo_id is not null then
    perform 1 from unfound_private.assets where id=new.photo_id for update;
    if exists(select 1 from public.treasures t where t.photo_id=new.photo_id and t.campus_id<>new.campus_id)
      then raise exception 'Photo belongs to another campus'; end if;
  end if;
  return new;
end $$;
create trigger guard_cross_campus_photo before insert or update of photo_id,campus_id on public.treasures
  for each row execute function unfound_private.guard_cross_campus_photo();

create or replace function unfound_private.guest_eligibility(p_campus uuid,p_lon float8,p_lat float8,p_accuracy float8,p_observed timestamptz)
returns text language plpgsql stable security definer set search_path = '' as $$
declare b extensions.geometry; p extensions.geography;
begin
  if p_lon is null or p_lat is null or p_accuracy is null or p_observed is null
    or not (p_lon between -180 and 180 and p_lat between -90 and 90 and p_accuracy between 0 and 1000)
    or p_observed < now()-interval '30 seconds' or p_observed > now()+interval '5 seconds' then return 'uncertain'; end if;
  select boundary into b from public.campuses where id=p_campus and boundary_status='approved' and not is_test_fixture;
  if b is null or p_accuracy>100 then return 'uncertain'; end if;
  p := extensions.st_setsrid(extensions.st_makepoint(p_lon,p_lat),4326)::extensions.geography;
  if extensions.st_covers(b,extensions.st_buffer(p,greatest(p_accuracy,1))::extensions.geometry) then return 'inside'; end if;
  if not extensions.st_dwithin(b::extensions.geography,p,greatest(p_accuracy,1)) then return 'outside'; end if;
  return 'uncertain';
end $$;

create function public.enter_owner_lab() returns uuid
language plpgsql security definer set search_path = '' as $$
declare lab constant uuid:='10000000-0000-4000-8000-000000000003';
  home constant uuid:='10000000-0000-4000-8000-000000000002'; u uuid:=auth.uid();
begin
  if not unfound_private.is_admin(home) then raise exception 'Not authorized'; end if;
  insert into unfound_private.owner_lab_access(user_id,granted_by) values(u,u)
    on conflict(user_id) do update set revoked_at=null,granted_by=u,granted_at=now();
  insert into public.memberships(user_id,campus_id,status,verified_at) values(u,lab,'verified',now())
    on conflict(user_id,campus_id) do update set status='verified',verified_at=now(),expires_at=null;
  insert into unfound_private.campus_roles(user_id,campus_id,role) values(u,lab,'admin') on conflict do nothing;
  return lab;
end $$;
create function public.set_owner_lab_participant(p_email text,p_enabled boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare lab constant uuid:='10000000-0000-4000-8000-000000000003';
  home constant uuid:='10000000-0000-4000-8000-000000000002'; target uuid;
begin
  if not unfound_private.is_admin(home) or p_enabled is null then raise exception 'Not authorized'; end if;
  select u.id into target from auth.users u where lower(u.email)=lower(btrim(p_email))
    and u.email_confirmed_at is not null and (
      exists(select 1 from public.memberships m where m.user_id=u.id and m.campus_id=home
        and m.status='verified' and (m.expires_at is null or m.expires_at>now()))
      or (not p_enabled and exists(select 1 from unfound_private.owner_lab_access a where a.user_id=u.id)));
  if target is null or target=auth.uid() or exists(select 1 from unfound_private.campus_roles
    where user_id=target and campus_id=lab) then raise exception 'Participant unavailable'; end if;
  if p_enabled then
    insert into unfound_private.owner_lab_access(user_id,granted_by) values(target,auth.uid())
      on conflict(user_id) do update set revoked_at=null,granted_by=auth.uid(),granted_at=now();
    insert into public.memberships(user_id,campus_id,status,verified_at) values(target,lab,'verified',now())
      on conflict(user_id,campus_id) do update set status='verified',verified_at=now(),expires_at=null;
  else
    update unfound_private.owner_lab_access set revoked_at=now() where user_id=target;
    update public.memberships set status='suspended' where user_id=target and campus_id=lab;
  end if;
end $$;

-- Destructive cleanup is limited to this lab and a single explicit treasure.
-- Objects shared with other records are never removed.
create function public.prepare_owner_lab_cleanup(p_treasure uuid) returns uuid[]
language plpgsql security definer set search_path = '' as $$
declare lab constant uuid:='10000000-0000-4000-8000-000000000003';
  ids uuid[]; asset uuid; cleaned uuid[]:='{}';
begin
  if not unfound_private.is_admin('10000000-0000-4000-8000-000000000002')
    or not unfound_private.is_admin(lab) then raise exception 'Not authorized'; end if;
  perform 1 from public.treasures where id=p_treasure and campus_id=lab for update;
  if not found then raise exception 'Test treasure unavailable'; end if;
  select array_agg(distinct id) into ids from (
    select photo_id as id from public.treasures where id=p_treasure and photo_id is not null
    union all select proof_id from public.claims where treasure_id=p_treasure and proof_id is not null
  ) x;
  delete from unfound_private.moderation_actions where report_id in
    (select id from public.reports where treasure_id=p_treasure);
  delete from public.reports where treasure_id=p_treasure;
  delete from public.claims where treasure_id=p_treasure;
  delete from public.treasures where id=p_treasure and campus_id=lab;
  foreach asset in array coalesce(ids,'{}'::uuid[]) loop
    if not exists(select 1 from public.treasures where photo_id=asset)
      and not exists(select 1 from public.claims where proof_id=asset)
      and not exists(select 1 from public.profiles where avatar_asset_id=asset) then
      delete from unfound_private.assets where id=asset and bucket in ('treasure-photos','discovery-proofs');
      if found then
        update unfound_private.image_uploads set state='cleanup' where id=asset;
        cleaned := array_append(cleaned,asset);
      end if;
    end if;
  end loop;
  return cleaned;
end $$;
create function public.owner_lab_cleanup_objects(p_ids uuid[]) returns setof jsonb
language sql security definer set search_path = '' as $$
  select jsonb_build_object('id',id,'bucket',bucket,'key',object_key)
    from unfound_private.image_uploads where id=any(p_ids) and state='cleanup'
$$;
revoke all on function unfound_private.guard_owner_lab_membership(),unfound_private.guard_owner_lab_guest()
  from public,anon,authenticated;
revoke all on function unfound_private.member_for(uuid,uuid),unfound_private.guard_cross_campus_photo()
  from public,anon,authenticated;
revoke all on function public.enter_owner_lab(),public.set_owner_lab_participant(text,boolean),
  public.prepare_owner_lab_cleanup(uuid),public.owner_lab_cleanup_objects(uuid[]) from public,anon,authenticated;
grant execute on function public.enter_owner_lab(),public.set_owner_lab_participant(text,boolean),
  public.prepare_owner_lab_cleanup(uuid) to authenticated;
grant execute on function public.owner_lab_cleanup_objects(uuid[]) to service_role;
