-- Follow-up safeguards for duplicate direct invitations and retention.
alter table unfound_private.student_registry add column suspended_at timestamptz;
alter table unfound_private.onboarding_audit add column target_user uuid references auth.users(id) on delete set null;

create or replace function public.admin_create_invitation(p_campus uuid,p_name text,p_email text,p_student text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare n text:=btrim(p_name); e text:=lower(btrim(p_email)); s text:=upper(btrim(p_student)); rid uuid;
begin
  if not unfound_private.is_admin(p_campus) then raise exception 'Not authorized'; end if;
  if not unfound_private.consume_rate('onboarding-invite',20,3600) then raise exception 'Rate limited'; end if;
  if not unfound_private.valid_access_fields(n,e,s) then raise exception 'Invalid fields'; end if;
  if exists(select 1 from unfound_private.student_registry where campus_id=p_campus and student_id=s)
    or exists(select 1 from auth.users u join public.memberships m on m.user_id=u.id
      where m.campus_id=p_campus and lower(u.email)=e and m.status in ('verified','suspended')) then
    raise exception 'Account already has a campus record'; end if;
  insert into unfound_private.access_requests(campus_id,full_name,email,student_id) values(p_campus,n,e,s)
    on conflict do nothing returning id into rid;
  if rid is null then raise exception 'Request already exists'; end if;
  insert into unfound_private.onboarding_audit(campus_id,actor_id,request_id,event) values(p_campus,auth.uid(),rid,'submitted');
  return rid;
end $$;

create or replace function public.admin_prepare_invitation(p_campus uuid,p_id uuid) returns jsonb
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
    if not exists(select 1 from unfound_private.access_requests where id=p_id and linked_user=uid) then
      raise exception 'Existing account requires operator review'; end if;
    update unfound_private.access_requests set delivery='existing_account',lease=null where id=p_id;
    insert into unfound_private.onboarding_audit(campus_id,actor_id,request_id,event) values(p_campus,auth.uid(),p_id,'existing_account');
    return jsonb_build_object('existing',true);
  end if;
  return jsonb_build_object('existing',false,'email',r.email,'lease',token);
end $$;

create or replace function public.admin_suspend_student(p_campus uuid,p_user uuid) returns void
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
  update unfound_private.student_registry set suspended_at=now() where campus_id=p_campus and user_id=p_user;
  insert into unfound_private.onboarding_audit(campus_id,actor_id,target_user,event) values(p_campus,auth.uid(),p_user,'suspended');
end $$;

create or replace function public.prune_onboarding() returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from unfound_private.access_requests where
    (status='rejected' and reviewed_at<now()-interval '30 days') or
    (status='pending' and created_at<now()-interval '90 days') or
    (status='approved' and linked_user is null and coalesce(last_attempt_at,created_at)<now()-interval '30 days') or
    (status='approved' and linked_user is not null and created_at<now()-interval '90 days');
  delete from unfound_private.student_registry where suspended_at<now()-interval '90 days';
  delete from unfound_private.onboarding_windows where window_start<now()-interval '2 days';
  delete from unfound_private.onboarding_audit where created_at<now()-interval '180 days';
end $$;
