-- Run on Supabase PostgreSQL. PostGIS and pgcrypto must live in extensions.
create schema if not exists extensions;
create extension if not exists postgis with schema extensions;
create extension if not exists pgcrypto with schema extensions;
do $$ begin
  if exists (select 1 from pg_catalog.pg_extension e join pg_catalog.pg_namespace n on n.oid=e.extnamespace
    where e.extname in ('postgis','pgcrypto') and n.nspname <> 'extensions') then
    raise exception 'Review existing extension schema before applying UNFOUND migrations';
  end if;
end $$;
create schema unfound_private;
revoke all on schema unfound_private from public, anon, authenticated;
grant usage on schema unfound_private to authenticated;

create table public.universities (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 160),
  created_at timestamptz not null default now()
);
create table public.campuses (
  id uuid primary key default gen_random_uuid(),
  university_id uuid not null references public.universities(id),
  name text not null check (char_length(name) between 2 and 160),
  boundary extensions.geometry(MultiPolygon,4326),
  boundary_status text not null default 'provisional' check (boundary_status in ('provisional','approved')),
  placement_policy_approved boolean not null default false,
  created_at timestamptz not null default now(),
  check (boundary is null or (extensions.st_isvalid(boundary) and not extensions.st_isempty(boundary))),
  check (boundary_status <> 'approved' or boundary is not null)
);
create index campuses_boundary_gist on public.campuses using gist(boundary);
create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Student' check (char_length(display_name) between 1 and 80),
  avatar_asset_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.memberships (
  user_id uuid not null references auth.users(id) on delete cascade,
  campus_id uuid not null references public.campuses(id),
  status text not null default 'pending' check (status in ('pending','verified','suspended')),
  verified_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  primary key(user_id,campus_id),
  check (status <> 'verified' or verified_at is not null)
);
create index memberships_campus_status on public.memberships(campus_id,status);
create table unfound_private.campus_roles (
  user_id uuid not null references auth.users(id) on delete cascade,
  campus_id uuid not null references public.campuses(id),
  role text not null check (role = 'admin'),
  granted_at timestamptz not null default now(),
  primary key(user_id,campus_id,role)
);
create table unfound_private.approved_areas (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid not null references public.campuses(id),
  boundary extensions.geometry(MultiPolygon,4326) not null,
  approved_at timestamptz not null,
  check (extensions.st_isvalid(boundary) and not extensions.st_isempty(boundary))
);
create index approved_areas_gist on unfound_private.approved_areas using gist(boundary);
create table public.buildings (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid not null references public.campuses(id),
  name text not null,
  approved boolean not null default false,
  unique(campus_id,name),
  unique(id,campus_id)
);
create table public.building_floors (
  id uuid primary key default gen_random_uuid(),
  building_id uuid not null references public.buildings(id),
  label text not null,
  approved boolean not null default false,
  unique(building_id,label),
  unique(id,building_id)
);
create table unfound_private.assets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  bucket text not null check (bucket in ('treasure-photos','discovery-proofs','avatars')),
  object_key text not null unique,
  bytes integer not null check (bytes > 0),
  width integer not null check (width between 1 and 1280),
  height integer not null check (height between 1 and 1280),
  validated_at timestamptz,
  created_at timestamptz not null default now(),
  check (bytes <= case when bucket='avatars' then 30000 else 150000 end)
);
alter table public.profiles add constraint profiles_avatar_fk foreign key(avatar_asset_id) references unfound_private.assets(id);
create table public.treasures (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid not null references public.campuses(id),
  creator_id uuid not null references auth.users(id),
  title text not null check (char_length(btrim(title)) between 3 and 80),
  description text not null check (char_length(btrim(description)) between 10 and 1000),
  category text not null check (category in ('Ceramic','Print','Sculpture','Metalwork','Letters','Books')),
  difficulty text not null check (difficulty in ('Easy','Moderate','Challenging')),
  anonymous boolean not null default false,
  state text not null default 'active' check (state in ('active','claimed','missing','expired')),
  placement_type text not null check (placement_type in ('outdoor','indoor')),
  zone_center extensions.geography(Point,4326),
  zone_radius integer,
  building_id uuid,
  floor_id uuid,
  photo_id uuid references unfound_private.assets(id),
  requires_confirmation boolean not null default false,
  hidden boolean not null default false,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key(building_id,campus_id) references public.buildings(id,campus_id),
  foreign key(floor_id,building_id) references public.building_floors(id,building_id),
  check ((placement_type='outdoor' and zone_center is not null and zone_radius between 5 and 100
    and building_id is null and floor_id is null) or
    (placement_type='indoor' and zone_center is null and zone_radius is null and building_id is not null and floor_id is not null)),
  check (expires_at > created_at)
);
create index treasures_campus_state on public.treasures(campus_id,state,expires_at);
create index treasures_creator_created on public.treasures(creator_id,created_at desc);
create index treasures_zone_gist on public.treasures using gist(zone_center);
create table unfound_private.placements (
  treasure_id uuid primary key references public.treasures(id) on delete cascade,
  exact_point extensions.geography(Point,4326),
  room_hint text check (char_length(room_hint) <= 100)
);
create table unfound_private.codes (
  treasure_id uuid primary key references public.treasures(id) on delete cascade,
  verifier bytea not null check (octet_length(verifier)=32)
);
create table public.treasure_clues (
  treasure_id uuid not null references public.treasures(id) on delete cascade,
  ordinal integer not null check (ordinal between 1 and 5),
  clue text not null check (char_length(btrim(clue)) between 1 and 200),
  primary key(treasure_id,ordinal)
);
create table public.claims (
  id uuid primary key default gen_random_uuid(),
  treasure_id uuid not null references public.treasures(id),
  finder_id uuid not null references auth.users(id),
  proof_id uuid references unfound_private.assets(id),
  status text not null check (status in ('pending','confirmed','rejected')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
create unique index one_live_claim on public.claims(treasure_id) where status in ('pending','confirmed');
create index claims_finder_created on public.claims(finder_id,created_at desc);
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  treasure_id uuid not null references public.treasures(id),
  reporter_id uuid not null references auth.users(id),
  reason text not null check (reason in ('safety','missing','privacy','abuse','other')),
  details text not null default '' check (char_length(details) <= 500),
  status text not null default 'open' check (status in ('open','dismissed','removed')),
  created_at timestamptz not null default now()
);
create unique index one_open_report on public.reports(treasure_id,reporter_id) where status='open';
create index reports_status_created on public.reports(status,created_at);
create table unfound_private.moderation_actions (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null references auth.users(id),
  campus_id uuid not null references public.campuses(id),
  report_id uuid not null references public.reports(id),
  action text not null check (action in ('dismissed','removed')),
  reason text not null check (char_length(reason) between 1 and 500),
  created_at timestamptz not null default now()
);
create table unfound_private.rate_windows (
  user_id uuid not null references auth.users(id) on delete cascade,
  scope text not null,
  window_start timestamptz not null,
  attempts integer not null,
  primary key(user_id,scope,window_start)
);
-- Private tables have no client privileges, including through default grants.
revoke all on all tables in schema unfound_private from public, anon, authenticated;
alter table unfound_private.campus_roles enable row level security;
alter table unfound_private.approved_areas enable row level security;
alter table unfound_private.assets enable row level security;
alter table unfound_private.placements enable row level security;
alter table unfound_private.codes enable row level security;
alter table unfound_private.moderation_actions enable row level security;
alter table unfound_private.rate_windows enable row level security;
