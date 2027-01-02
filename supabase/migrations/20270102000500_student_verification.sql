-- Student identity review is separate from membership and publishing authority.
alter table unfound_private.access_requests
  add column verification_status text not null default 'unreviewed'
    check (verification_status in ('unreviewed','additional_required','verified')),
  add column verification_source text check (verification_source in ('manual','directory')),
  add column verified_by uuid references auth.users(id),
  add column verified_at timestamptz;

create table unfound_private.student_verification_reviews (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references unfound_private.access_requests(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  status text not null check (status in ('additional_required','verified')),
  source text check (source in ('manual','directory')),
  created_at timestamptz not null default now()
);
create table unfound_private.student_directory_batches (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid not null references public.campuses(id),
  source text not null check (char_length(source) between 2 and 80),
  academic_batch text not null check (char_length(academic_batch) between 2 and 40),
  observed_at timestamptz not null,
  verified_until timestamptz not null,
  created_at timestamptz not null default now(),
  unique(campus_id,source,academic_batch),
  check (verified_until>observed_at)
);
create table unfound_private.student_directory_entries (
  campus_id uuid not null references public.campuses(id),
  student_id text not null check (student_id ~ '^[A-Z0-9][A-Z0-9._/-]{2,39}$'),
  full_name text not null check (char_length(btrim(full_name)) between 2 and 80),
  department text check (char_length(department)<=80),
  batch_id uuid not null references unfound_private.student_directory_batches(id),
  primary key(campus_id,student_id)
);
alter table unfound_private.student_verification_reviews enable row level security;
alter table unfound_private.student_directory_batches enable row level security;
alter table unfound_private.student_directory_entries enable row level security;
revoke all on unfound_private.student_verification_reviews, unfound_private.student_directory_batches,
  unfound_private.student_directory_entries from public,anon,authenticated;

-- Requests whose email differs from the configured format require manual review.
-- No email format, directory match or ID alone grants membership.
create function unfound_private.flag_email_exception() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.email <> lower(new.student_id)||'@kluniversity.in' then
    new.verification_status := 'additional_required';
  end if;
  return new;
end $$;
create trigger flag_email_exception before insert on unfound_private.access_requests
  for each row execute function unfound_private.flag_email_exception();

create function unfound_private.require_student_review() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status='approved' and (tg_op='INSERT' or old.status is distinct from new.status)
    and new.verification_status<>'verified' then raise exception 'Student verification required'; end if;
  return new;
end $$;
create trigger require_student_review before insert or update on unfound_private.access_requests
  for each row execute function unfound_private.require_student_review();

create function unfound_private.require_invitation_review() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.kind='creator' and new.status in ('issued','redeeming','redeemed') and not exists(
    select 1 from unfound_private.access_requests r where r.id=new.request_id
      and r.campus_id=new.campus_id and r.verification_status='verified' and r.status='approved'
  ) then raise exception 'Student verification required'; end if;
  return new;
end $$;
create trigger require_invitation_review before insert or update on unfound_private.manual_invitations
  for each row execute function unfound_private.require_invitation_review();

create or replace function public.admin_access_requests(p_campus uuid,p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not unfound_private.is_admin(p_campus) then raise exception 'Not authorized'; end if;
  return coalesce((select jsonb_agg(to_jsonb(x)) from (
    select id,full_name,email,student_id,status,delivery,linked_user is not null as activated,created_at,
      last_attempt_at,verification_status,verification_source
    from unfound_private.access_requests where campus_id=p_campus
    order by (status='pending') desc,created_at desc,id limit 100 offset greatest(0,least(p_offset,1000000))
  ) x),'[]'::jsonb);
end $$;

create function public.admin_review_student(p_campus uuid,p_request uuid,p_status text,p_source text,p_attested boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare r unfound_private.access_requests;
begin
  if not unfound_private.is_admin(p_campus) or p_status not in ('verified','additional_required')
    then raise exception 'Not authorized'; end if;
  select * into r from unfound_private.access_requests where id=p_request and campus_id=p_campus for update;
  if not found or r.linked_user is not null or r.status='rejected' then raise exception 'Request unavailable'; end if;
  if p_status='verified' then
    if not coalesce(p_attested,false) or p_source not in ('manual','directory') or p_source is null
      then raise exception 'Verification attestation required'; end if;
    if p_source='directory' and not exists(
      select 1 from unfound_private.student_directory_entries e
        join unfound_private.student_directory_batches b on b.id=e.batch_id and b.campus_id=e.campus_id
      where e.campus_id=p_campus and e.student_id=r.student_id
        and lower(btrim(e.full_name))=lower(btrim(r.full_name))
        and b.observed_at<=now() and b.verified_until>now()
    ) then raise exception 'Current directory match required'; end if;
    update unfound_private.access_requests set verification_status='verified',verification_source=p_source,
      verified_by=auth.uid(),verified_at=now() where id=p_request;
  else
    update unfound_private.manual_invitations set status='revoked'
      where request_id=p_request and status='issued';
    update unfound_private.access_requests set verification_status='additional_required',verification_source=null,
      verified_by=null,verified_at=null,status='pending' where id=p_request;
  end if;
  insert into unfound_private.student_verification_reviews(request_id,actor_id,status,source)
    values(p_request,auth.uid(),p_status,case when p_status='verified' then p_source end);
end $$;

-- Signed-in users can request access without creating another account.
create function public.request_creator_access(p_campus uuid,p_student text) returns text
language plpgsql security definer set search_path = '' as $$
declare u uuid:=auth.uid(); e text; n text; s text:=upper(btrim(p_student)); rid uuid;
begin
  select lower(email) into e from auth.users where id=u and email_confirmed_at is not null;
  select display_name into n from public.profiles where user_id=u;
  if u is null or e is null or not unfound_private.valid_access_fields(n,e,s)
    or not exists(select 1 from public.campuses where id=p_campus and not is_test_fixture)
    then raise exception 'Request unavailable'; end if;
  if not unfound_private.consume_rate('creator-request',5,3600) then raise exception 'Rate limited'; end if;
  if exists(select 1 from public.memberships where user_id=u and campus_id=p_campus and status='suspended')
    then raise exception 'Request unavailable'; end if;
  insert into unfound_private.access_requests(campus_id,full_name,email,student_id)
    values(p_campus,n,e,s) on conflict do nothing returning id into rid;
  if rid is not null then insert into unfound_private.onboarding_audit(campus_id,actor_id,request_id,event)
    values(p_campus,u,rid,'submitted'); end if;
  return 'received';
end $$;
create function public.my_creator_access(p_campus uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select case when m.status='suspended' then 'suspended' end
    from public.memberships m where m.user_id=auth.uid() and m.campus_id=p_campus and m.status='suspended'),
    (select case when r.status='pending' and r.verification_status='additional_required'
      then 'additional_required' else r.status end
      from unfound_private.access_requests r join auth.users u on lower(u.email)=r.email
      where u.id=auth.uid() and u.email_confirmed_at is not null and r.campus_id=p_campus),
    'not_requested')
$$;

-- An already authenticated, confirmed account needs no second invitation.
-- Only an administrator may associate it after the same identity review.
create function public.admin_approve_existing_creator(p_campus uuid,p_request uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare r unfound_private.access_requests; uid uuid; iid uuid;
begin
  if not unfound_private.is_admin(p_campus) then raise exception 'Not authorized'; end if;
  select * into r from unfound_private.access_requests where id=p_request and campus_id=p_campus for update;
  if not found or r.verification_status<>'verified' or r.status<>'pending' or r.linked_user is not null
    then raise exception 'Request unavailable'; end if;
  select id into uid from auth.users where lower(email)=r.email and email_confirmed_at is not null
    and (banned_until is null or banned_until<now());
  if uid is null or exists(select 1 from public.memberships where user_id=uid and campus_id=p_campus)
    or exists(select 1 from unfound_private.student_registry where campus_id=p_campus and (user_id=uid or student_id=r.student_id))
    then raise exception 'Account unavailable'; end if;
  update unfound_private.access_requests set status='approved',linked_user=uid,reviewed_by=auth.uid(),reviewed_at=now()
    where id=p_request;
  insert into unfound_private.manual_invitations(token_hash,campus_id,request_id,kind,status,issued_by,redeemed_at)
    values(encode(extensions.gen_random_bytes(32),'hex'),p_campus,p_request,'creator','redeemed',auth.uid(),now())
    returning id into iid;
  insert into unfound_private.student_registry(campus_id,user_id,student_id) values(p_campus,uid,r.student_id);
  insert into public.memberships(user_id,campus_id,status,verified_at) values(uid,p_campus,'verified',now());
  insert into unfound_private.creator_attestations(user_id,campus_id,verified_by,invitation_id)
    values(uid,p_campus,auth.uid(),iid);
  insert into unfound_private.onboarding_audit(campus_id,actor_id,request_id,event)
    values(p_campus,auth.uid(),p_request,'approved');
end $$;

revoke all on function unfound_private.flag_email_exception(),unfound_private.require_student_review(),
  unfound_private.require_invitation_review() from public,anon,authenticated;
revoke all on function public.admin_review_student(uuid,uuid,text,text,boolean),
  public.request_creator_access(uuid,text),public.my_creator_access(uuid),
  public.admin_approve_existing_creator(uuid,uuid) from public,anon,authenticated;
grant execute on function public.admin_review_student(uuid,uuid,text,text,boolean),
  public.admin_approve_existing_creator(uuid,uuid),public.request_creator_access(uuid,text),
  public.my_creator_access(uuid) to authenticated;
