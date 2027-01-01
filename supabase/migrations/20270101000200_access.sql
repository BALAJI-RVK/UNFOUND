-- No direct client access to treasure, clue, claim or report rows. Their
-- projections and mutations are exposed only through checked RPCs.
do $$ declare t text; begin
  foreach t in array array['universities','campuses','profiles','memberships','buildings',
    'building_floors','treasures','treasure_clues','claims','reports'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on table public.%I from public, anon, authenticated',t);
  end loop;
end $$;

create function unfound_private.is_member(p_campus uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.memberships m where m.user_id=auth.uid()
    and m.campus_id=p_campus and m.status='verified'
    and (m.expires_at is null or m.expires_at > now()))
$$;
create function unfound_private.is_admin(p_campus uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select unfound_private.is_member(p_campus) and exists(
    select 1 from unfound_private.campus_roles r where r.user_id=auth.uid()
      and r.campus_id=p_campus and r.role='admin')
$$;
create function unfound_private.create_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles(user_id) values(new.id) on conflict do nothing;
  return new;
end $$;
create trigger unfound_profile_created after insert on auth.users
  for each row execute function unfound_private.create_profile();
insert into public.profiles(user_id) select id from auth.users on conflict do nothing;
create function unfound_private.touch_profile() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at=now(); return new; end $$;
create trigger profile_updated before update on public.profiles
  for each row execute function unfound_private.touch_profile();
create policy profile_self_read on public.profiles for select to authenticated using (user_id=auth.uid());
create policy profile_self_edit on public.profiles for update to authenticated
  using (user_id=auth.uid()) with check (user_id=auth.uid());
grant select on public.profiles to authenticated;
grant update(display_name) on public.profiles to authenticated;
create policy membership_self_read on public.memberships for select to authenticated using (user_id=auth.uid());
grant select on public.memberships to authenticated;
create policy campus_member_read on public.campuses for select to authenticated
  using (unfound_private.is_member(id));
create policy university_member_read on public.universities for select to authenticated using (
  exists(select 1 from public.campuses c where c.university_id=universities.id and unfound_private.is_member(c.id)));
create policy building_member_read on public.buildings for select to authenticated
  using (approved and unfound_private.is_member(campus_id));
create policy floor_member_read on public.building_floors for select to authenticated using (
  approved and exists(select 1 from public.buildings b where b.id=building_id and b.approved
    and unfound_private.is_member(b.campus_id)));
grant select on public.campuses, public.universities, public.buildings, public.building_floors to authenticated;

-- Fixed-window counters persist on rejected attempts when the RPC returns
-- normally. This helper is never directly executable by client roles.
create function unfound_private.consume_rate(p_scope text, p_limit integer, p_seconds integer)
returns boolean language plpgsql security definer set search_path = '' as $$
declare n integer; w timestamptz;
begin
  if auth.uid() is null then return false; end if;
  w := to_timestamp(floor(extract(epoch from now()) / p_seconds) * p_seconds);
  insert into unfound_private.rate_windows(user_id,scope,window_start,attempts)
    values(auth.uid(),p_scope,w,1)
    on conflict(user_id,scope,window_start) do update
      set attempts=unfound_private.rate_windows.attempts+1 returning attempts into n;
  return n <= p_limit;
end $$;

-- Admins must first be bootstrapped by a database operator. Roles cannot be
-- granted through the API. An admin cannot verify or suspend themselves.
create function public.admin_set_membership(p_campus uuid, p_user uuid, p_status text, p_expires timestamptz default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not unfound_private.is_admin(p_campus) or p_user=auth.uid() or p_status not in ('verified','suspended','pending')
    or p_expires is not null and p_expires <= now() then raise exception 'Not authorized'; end if;
  if exists(select 1 from unfound_private.campus_roles where user_id=p_user and campus_id=p_campus) then
    raise exception 'Administrator membership requires operator review';
  end if;
  insert into public.memberships(user_id,campus_id,status,verified_at,expires_at)
    values(p_user,p_campus,p_status,case when p_status='verified' then now() end,p_expires)
    on conflict(user_id,campus_id) do update set status=excluded.status,
      verified_at=excluded.verified_at, expires_at=excluded.expires_at;
end $$;
revoke all on all functions in schema unfound_private from public, anon, authenticated;
grant execute on function unfound_private.is_member(uuid), unfound_private.is_admin(uuid) to authenticated;
revoke all on function public.admin_set_membership(uuid,uuid,text,timestamptz) from public, anon, authenticated;
grant execute on function public.admin_set_membership(uuid,uuid,text,timestamptz) to authenticated;
