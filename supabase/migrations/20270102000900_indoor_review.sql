-- Requests contain names only. Approval never invents a map position or approves a campus.
create table unfound_private.indoor_place_requests (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid not null references public.campuses(id),
  user_id uuid not null references auth.users(id) on delete cascade,
  building_name text not null check (char_length(building_name) between 2 and 100),
  floor_label text not null check (char_length(floor_label) between 1 and 60),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now(), reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete set null
);
alter table unfound_private.indoor_place_requests enable row level security;
revoke all on unfound_private.indoor_place_requests from public,anon,authenticated;
create unique index indoor_request_pending on unfound_private.indoor_place_requests
  (campus_id,user_id,lower(building_name),lower(floor_label)) where status='pending';
create index indoor_request_queue on unfound_private.indoor_place_requests(campus_id,status,created_at);

create function public.request_indoor_place(p_campus uuid,p_building text,p_floor text)
returns text language plpgsql security definer set search_path = '' as $$
declare b text:=btrim(p_building); f text:=btrim(p_floor);
begin
  if not unfound_private.is_member(p_campus) then raise exception 'Not authorized'; end if;
  if b is null or f is null or char_length(b) not between 2 and 100 or char_length(f) not between 1 and 60
    or b ~ '[[:cntrl:]]' or f ~ '[[:cntrl:]]' then return 'invalid'; end if;
  if not unfound_private.consume_rate('indoor:request',10,3600) then return 'limited'; end if;
  insert into unfound_private.indoor_place_requests(campus_id,user_id,building_name,floor_label)
    values(p_campus,auth.uid(),b,f) on conflict do nothing;
  return 'pending';
end $$;
create function public.indoor_place_queue(p_campus uuid)
returns setof jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id',r.id,'building',r.building_name,'floor',r.floor_label,'created_at',r.created_at)
  from unfound_private.indoor_place_requests r where r.campus_id=p_campus and r.status='pending'
    and unfound_private.is_admin(p_campus) order by r.created_at limit 100
$$;
create function public.review_indoor_place(p_id uuid,p_approve boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare r unfound_private.indoor_place_requests%rowtype; b uuid;
begin
  select * into r from unfound_private.indoor_place_requests where id=p_id for update;
  if not found or not unfound_private.is_admin(r.campus_id) or p_approve is null or r.status<>'pending'
    then raise exception 'Not authorized'; end if;
  if p_approve then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(r.campus_id::text,0));
    select id into b from public.buildings where campus_id=r.campus_id and lower(name)=lower(r.building_name) limit 1;
    if b is null then
      insert into public.buildings(campus_id,name,approved) values(r.campus_id,r.building_name,true) returning id into b;
    else update public.buildings set approved=true where id=b; end if;
    insert into public.building_floors(building_id,label,approved) values(b,r.floor_label,true)
      on conflict(building_id,label) do update set approved=true;
  end if;
  update unfound_private.indoor_place_requests set status=case when p_approve then 'approved' else 'rejected' end,
    reviewed_at=now(),reviewed_by=auth.uid() where id=p_id;
end $$;
revoke all on function public.request_indoor_place(uuid,text,text),public.indoor_place_queue(uuid),
  public.review_indoor_place(uuid,boolean) from public,anon,authenticated;
grant execute on function public.request_indoor_place(uuid,text,text),public.indoor_place_queue(uuid),
  public.review_indoor_place(uuid,boolean) to authenticated;

-- Operator-only, expiring test identities cannot acquire access to real campuses.
create table unfound_private.lab_test_identities (
  user_id uuid primary key references auth.users(id) on delete cascade,
  expires_at timestamptz not null
);
alter table unfound_private.lab_test_identities enable row level security;
revoke all on unfound_private.lab_test_identities from public,anon,authenticated;
create or replace function unfound_private.member_for(p_user uuid,p_campus uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.memberships m join auth.users u on u.id=m.user_id
    join public.campuses c on c.id=m.campus_id
    where m.user_id=p_user and m.campus_id=p_campus and m.status='verified'
      and u.email_confirmed_at is not null and (m.expires_at is null or m.expires_at>now())
      and (not exists(select 1 from unfound_private.lab_test_identities x where x.user_id=p_user)
        or (c.is_owner_lab and exists(select 1 from unfound_private.lab_test_identities x
          where x.user_id=p_user and x.expires_at>now())))
      and (not c.is_owner_lab or (
        exists(select 1 from unfound_private.owner_lab_access a where a.user_id=p_user and a.revoked_at is null)
        and (exists(select 1 from unfound_private.lab_test_identities x where x.user_id=p_user and x.expires_at>now())
          or exists(select 1 from public.memberships h where h.user_id=p_user
            and h.campus_id='10000000-0000-4000-8000-000000000002' and h.status='verified'
            and (h.expires_at is null or h.expires_at>now()))))))
$$;
create or replace function unfound_private.is_member(p_campus uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select unfound_private.member_for(auth.uid(),p_campus)
$$;
-- Run by the existing trusted maintenance job. Claims never reference previews.
create function public.prune_zone_previews() returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin delete from unfound_private.zone_previews where expires_at<now(); get diagnostics n=row_count; return n; end $$;
revoke all on function public.prune_zone_previews() from public,anon,authenticated;
grant execute on function public.prune_zone_previews() to service_role;
