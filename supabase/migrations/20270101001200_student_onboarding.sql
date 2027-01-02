-- Private onboarding records. The seeded campus remains provisional.
create table unfound_private.access_requests (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid not null references public.campuses(id),
  full_name text not null check (char_length(full_name) between 2 and 80),
  email text not null check (char_length(email) <= 254 and email = lower(btrim(email))),
  student_id text not null check (student_id ~ '^[A-Z0-9][A-Z0-9._/-]{2,39}$'),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  delivery text not null default 'none' check (delivery in ('none','sending','accepted','failed','existing_account')),
  linked_user uuid references auth.users(id) on delete set null,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  last_attempt_at timestamptz,
  lease uuid,
  created_at timestamptz not null default now(),
  unique(campus_id,email), unique(campus_id,student_id)
);
create index access_requests_queue on unfound_private.access_requests(campus_id,status,created_at desc);
create table unfound_private.student_registry (
  campus_id uuid not null references public.campuses(id),
  user_id uuid not null references auth.users(id) on delete cascade,
  student_id text not null check (student_id ~ '^[A-Z0-9][A-Z0-9._/-]{2,39}$'),
  created_at timestamptz not null default now(),
  primary key(campus_id,user_id), unique(campus_id,student_id)
);
create table unfound_private.onboarding_windows (
  scope text not null, digest text not null, window_start timestamptz not null,
  attempts integer not null, primary key(scope,digest,window_start)
);
create index onboarding_windows_age on unfound_private.onboarding_windows(window_start);
create table unfound_private.onboarding_audit (
  id uuid primary key default gen_random_uuid(), campus_id uuid not null references public.campuses(id),
  actor_id uuid references auth.users(id) on delete set null, request_id uuid,
  event text not null check (event in ('submitted','approved','rejected','invitation_accepted','invitation_failed','existing_account','suspended','bootstrap')),
  created_at timestamptz not null default now()
);
alter table unfound_private.access_requests enable row level security;
alter table unfound_private.student_registry enable row level security;
alter table unfound_private.onboarding_windows enable row level security;
alter table unfound_private.onboarding_audit enable row level security;
revoke all on unfound_private.access_requests, unfound_private.student_registry,
  unfound_private.onboarding_windows, unfound_private.onboarding_audit from public, anon, authenticated;

-- A verified membership also requires a confirmed Auth email. Existing JWTs
-- recheck membership on every protected RPC and cannot bypass suspension.
create or replace function unfound_private.is_member(p_campus uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.memberships m join auth.users u on u.id=m.user_id
    where m.user_id=auth.uid() and m.campus_id=p_campus and m.status='verified'
    and u.email_confirmed_at is not null and (m.expires_at is null or m.expires_at>now()))
$$;

create function unfound_private.valid_access_fields(p_name text,p_email text,p_student text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(char_length(btrim(p_name)) between 2 and 80
    and p_name !~ '[[:cntrl:]]' and char_length(p_email) <= 254
    and p_email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    and p_student ~ '^[A-Z0-9][A-Z0-9._/-]{2,39}$',false)
$$;
create function unfound_private.onboarding_rate(p_scope text,p_digest text,p_seconds integer,p_limit integer)
returns boolean language plpgsql security definer set search_path = '' as $$
declare n integer; w timestamptz;
begin
  w := to_timestamp(floor(extract(epoch from now())/p_seconds)*p_seconds);
  insert into unfound_private.onboarding_windows(scope,digest,window_start,attempts) values(p_scope,p_digest,w,1)
    on conflict(scope,digest,window_start) do update set attempts=least(unfound_private.onboarding_windows.attempts+1,1000000)
    returning attempts into n;
  return n<=p_limit;
end $$;

-- Only the trusted Edge Function may submit. Its IP value is a keyed digest.
create function public.submit_access_request(p_name text,p_email text,p_student text,p_ip_digest text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare c constant uuid := '10000000-0000-4000-8000-000000000002';
  n text := btrim(p_name); e text := lower(btrim(p_email)); s text := upper(btrim(p_student)); rid uuid;
begin
  if not unfound_private.valid_access_fields(n,e,s) or p_ip_digest !~ '^[0-9a-f]{64}$' or p_ip_digest is null then
    return jsonb_build_object('result','invalid'); end if;
  if not unfound_private.onboarding_rate('global','all',3600,60) then return jsonb_build_object('result','limited'); end if;
  if not unfound_private.onboarding_rate('ip',p_ip_digest,3600,8)
    or not unfound_private.onboarding_rate('email',encode(extensions.digest(e,'sha256'),'hex'),86400,3) then
    return jsonb_build_object('result','limited'); end if;
  delete from unfound_private.onboarding_windows where window_start<now()-interval '2 days';
  -- Generic success for duplicates prevents account and applicant enumeration.
  if exists(select 1 from unfound_private.student_registry where campus_id=c and student_id=s)
    or exists(select 1 from auth.users u join public.memberships m on m.user_id=u.id
      where lower(u.email)=e and m.campus_id=c and m.status in ('verified','suspended')) then
    return jsonb_build_object('result','received'); end if;
  insert into unfound_private.access_requests(campus_id,full_name,email,student_id) values(c,n,e,s)
    on conflict do nothing returning id into rid;
  if rid is not null then insert into unfound_private.onboarding_audit(campus_id,request_id,event) values(c,rid,'submitted'); end if;
  return jsonb_build_object('result','received');
end $$;

-- Bind an approved request only to the Auth identity owning the confirmed email.
-- Never reactivate an existing suspended membership.
create function unfound_private.activate_access(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare r unfound_private.access_requests; e text;
begin
  select lower(email) into e from auth.users where id=p_user and email_confirmed_at is not null;
  if e is null then return; end if;
  for r in select * from unfound_private.access_requests where email=e and status='approved' and linked_user is null for update loop
    if exists(select 1 from public.memberships where campus_id=r.campus_id and user_id=p_user and status='suspended') then continue; end if;
    insert into unfound_private.student_registry(campus_id,user_id,student_id) values(r.campus_id,p_user,r.student_id)
      on conflict do nothing;
    if not exists(select 1 from unfound_private.student_registry where campus_id=r.campus_id and user_id=p_user and student_id=r.student_id) then continue; end if;
    insert into public.memberships(user_id,campus_id,status,verified_at) values(p_user,r.campus_id,'verified',now())
      on conflict(user_id,campus_id) do nothing;
    insert into public.profiles(user_id,display_name) values(p_user,r.full_name)
      on conflict(user_id) do update set display_name=excluded.display_name where public.profiles.display_name='Student';
    update unfound_private.access_requests set linked_user=p_user where id=r.id;
  end loop;
end $$;
create function unfound_private.on_auth_confirmed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.email_confirmed_at is not null then perform unfound_private.activate_access(new.id); end if;
  return new;
end $$;
create trigger unfound_onboarding_confirmed after insert or update of email_confirmed_at,email on auth.users
  for each row execute function unfound_private.on_auth_confirmed();

create function public.admin_access_requests(p_campus uuid,p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not unfound_private.is_admin(p_campus) then raise exception 'Not authorized'; end if;
  return coalesce((select jsonb_agg(to_jsonb(x)) from (
    select id,full_name,email,student_id,status,delivery,linked_user is not null as activated,created_at,last_attempt_at
    from unfound_private.access_requests where campus_id=p_campus
    order by (status='pending') desc,created_at desc,id limit 100 offset greatest(0,least(p_offset,1000000))
  ) x),'[]'::jsonb);
end $$;
create function public.admin_student_list(p_campus uuid,p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not unfound_private.is_admin(p_campus) then raise exception 'Not authorized'; end if;
  return coalesce((select jsonb_agg(to_jsonb(x)) from (
    select m.user_id,p.display_name,u.email,s.student_id,m.status,
      exists(select 1 from unfound_private.campus_roles r where r.user_id=m.user_id and r.campus_id=p_campus) as admin
    from public.memberships m join public.profiles p on p.user_id=m.user_id join auth.users u on u.id=m.user_id
    left join unfound_private.student_registry s on s.campus_id=m.campus_id and s.user_id=m.user_id
    where m.campus_id=p_campus order by p.display_name,m.user_id limit 100 offset greatest(0,least(p_offset,1000000))
  ) x),'[]'::jsonb);
end $$;
create function public.admin_create_invitation(p_campus uuid,p_name text,p_email text,p_student text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare n text:=btrim(p_name); e text:=lower(btrim(p_email)); s text:=upper(btrim(p_student)); rid uuid;
begin
  if not unfound_private.is_admin(p_campus) then raise exception 'Not authorized'; end if;
  if not unfound_private.consume_rate('onboarding-invite',20,3600) then raise exception 'Rate limited'; end if;
  if not unfound_private.valid_access_fields(n,e,s) then raise exception 'Invalid fields'; end if;
  insert into unfound_private.access_requests(campus_id,full_name,email,student_id) values(p_campus,n,e,s)
    on conflict do nothing returning id into rid;
  if rid is null then raise exception 'Request already exists'; end if;
  insert into unfound_private.onboarding_audit(campus_id,actor_id,request_id,event) values(p_campus,auth.uid(),rid,'submitted');
  return rid;
end $$;
create function public.admin_reject_access(p_campus uuid,p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not unfound_private.is_admin(p_campus) then raise exception 'Not authorized'; end if;
  update unfound_private.access_requests set status='rejected',reviewed_by=auth.uid(),reviewed_at=now()
    where id=p_id and campus_id=p_campus and status='pending';
  if not found then raise exception 'Request unavailable'; end if;
  insert into unfound_private.onboarding_audit(campus_id,actor_id,request_id,event) values(p_campus,auth.uid(),p_id,'rejected');
end $$;

-- A short lease prevents concurrent sends. Only the authorized caller receives
-- the address, and only the trusted Edge Function can finalize delivery.
create function public.admin_prepare_invitation(p_campus uuid,p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r unfound_private.access_requests; uid uuid; token uuid:=gen_random_uuid();
begin
  if not unfound_private.is_admin(p_campus) then raise exception 'Not authorized'; end if;
  select * into r from unfound_private.access_requests where id=p_id and campus_id=p_campus for update;
  if not found or r.status='rejected' or r.linked_user is not null then raise exception 'Request unavailable'; end if;
  if r.last_attempt_at > now()-interval '60 seconds' then raise exception 'Please wait before retrying'; end if;
  if not unfound_private.consume_rate('onboarding-invite',20,3600) then raise exception 'Rate limited'; end if;
  update unfound_private.access_requests set status='approved',reviewed_by=auth.uid(),reviewed_at=coalesce(reviewed_at,now()),
    delivery='sending',last_attempt_at=now(),lease=token where id=p_id;
  if r.status='pending' then insert into unfound_private.onboarding_audit(campus_id,actor_id,request_id,event)
    values(p_campus,auth.uid(),p_id,'approved'); end if;
  select id into uid from auth.users where lower(email)=r.email and email_confirmed_at is not null;
  if uid is not null then
    perform unfound_private.activate_access(uid);
    update unfound_private.access_requests set delivery='existing_account',lease=null where id=p_id;
    insert into unfound_private.onboarding_audit(campus_id,actor_id,request_id,event) values(p_campus,auth.uid(),p_id,'existing_account');
    return jsonb_build_object('existing',true);
  end if;
  return jsonb_build_object('existing',false,'email',r.email,'lease',token);
end $$;
create function public.finish_invitation(p_id uuid,p_lease uuid,p_accepted boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare c uuid;
begin
  update unfound_private.access_requests set delivery=case when p_accepted then 'accepted' else 'failed' end,lease=null
    where id=p_id and lease=p_lease and delivery='sending' returning campus_id into c;
  if c is null then raise exception 'Invitation unavailable'; end if;
  insert into unfound_private.onboarding_audit(campus_id,request_id,event)
    values(c,p_id,case when p_accepted then 'invitation_accepted' else 'invitation_failed' end);
end $$;

create function public.admin_suspend_student(p_campus uuid,p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare admins integer; target_admin boolean;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_campus::text,0));
  if not unfound_private.is_admin(p_campus) or p_user=auth.uid() then raise exception 'Not authorized'; end if;
  select exists(select 1 from unfound_private.campus_roles where campus_id=p_campus and user_id=p_user and role='admin') into target_admin;
  if target_admin then
    select count(*) into admins from unfound_private.campus_roles r join public.memberships m
      on m.campus_id=r.campus_id and m.user_id=r.user_id join auth.users u on u.id=r.user_id
      where r.campus_id=p_campus and r.role='admin' and m.status='verified' and u.email_confirmed_at is not null
      and (m.expires_at is null or m.expires_at>now());
    if admins<=1 then raise exception 'Cannot suspend the last administrator'; end if;
  end if;
  update public.memberships set status='suspended',verified_at=null,expires_at=null
    where campus_id=p_campus and user_id=p_user and status='verified';
  if not found then raise exception 'Active membership unavailable'; end if;
  insert into unfound_private.onboarding_audit(campus_id,actor_id,event) values(p_campus,auth.uid(),'suspended');
end $$;

-- Operator maintenance. Keep active registry identifiers while access exists.
create function public.prune_onboarding() returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from unfound_private.access_requests where
    (status='rejected' and reviewed_at<now()-interval '30 days') or
    (status='pending' and created_at<now()-interval '90 days') or
    (status='approved' and linked_user is not null and created_at<now()-interval '90 days');
  delete from unfound_private.onboarding_windows where window_start<now()-interval '2 days';
end $$;

revoke all on function unfound_private.valid_access_fields(text,text,text),unfound_private.onboarding_rate(text,text,integer,integer),
  unfound_private.activate_access(uuid),unfound_private.on_auth_confirmed() from public,anon,authenticated;
revoke all on function public.submit_access_request(text,text,text,text),public.finish_invitation(uuid,uuid,boolean),
  public.prune_onboarding(),public.admin_access_requests(uuid,integer),public.admin_student_list(uuid,integer),
  public.admin_create_invitation(uuid,text,text,text),public.admin_reject_access(uuid,uuid),
  public.admin_prepare_invitation(uuid,uuid),public.admin_suspend_student(uuid,uuid) from public,anon,authenticated;
grant execute on function public.submit_access_request(text,text,text,text),public.finish_invitation(uuid,uuid,boolean),
  public.prune_onboarding() to service_role;
grant execute on function public.admin_access_requests(uuid,integer),public.admin_student_list(uuid,integer),
  public.admin_create_invitation(uuid,text,text,text),public.admin_reject_access(uuid,uuid),
  public.admin_prepare_invitation(uuid,uuid),public.admin_suspend_student(uuid,uuid) to authenticated;
