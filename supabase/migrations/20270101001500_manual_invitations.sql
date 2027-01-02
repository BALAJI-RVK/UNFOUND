-- Manual invitations never create provider-generated login links.
create table unfound_private.manual_invitations (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  campus_id uuid not null references public.campuses(id),
  request_id uuid references unfound_private.access_requests(id) on delete set null,
  target_user uuid references auth.users(id),
  kind text not null check (kind in ('creator','recovery')),
  status text not null default 'issued' check (status in ('issued','redeeming','redeemed','revoked','failed')),
  issued_by uuid not null references auth.users(id),
  expires_at timestamptz not null default now()+interval '30 minutes',
  created_at timestamptz not null default now(),
  redeemed_at timestamptz,
  check ((kind='creator' and target_user is null)
    or (kind='recovery' and request_id is null and target_user is not null))
);
create unique index one_creator_invitation on unfound_private.manual_invitations(request_id)
  where kind='creator' and status in ('issued','redeeming');
create unique index one_recovery_invitation on unfound_private.manual_invitations(target_user,campus_id)
  where kind='recovery' and status in ('issued','redeeming');
create table unfound_private.creator_attestations (
  user_id uuid not null references auth.users(id),
  campus_id uuid not null references public.campuses(id),
  verified_by uuid not null references auth.users(id),
  invitation_id uuid not null references unfound_private.manual_invitations(id),
  verified_at timestamptz not null default now(),
  primary key(user_id,campus_id)
);
alter table unfound_private.manual_invitations enable row level security;
alter table unfound_private.creator_attestations enable row level security;
revoke all on unfound_private.manual_invitations,unfound_private.creator_attestations from public,anon,authenticated;

-- Retire email-triggered enrollment and the old invitation endpoint.
drop trigger unfound_onboarding_confirmed on auth.users;
revoke execute on function public.admin_prepare_invitation(uuid,uuid),public.admin_set_membership(uuid,uuid,text,timestamptz)
  from authenticated;

create function public.admin_issue_manual_invitation(p_campus uuid,p_request uuid,p_user uuid,p_hash text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r unfound_private.access_requests; iid uuid; expiry timestamptz;
begin
  if not unfound_private.is_admin(p_campus) or p_hash is null or p_hash !~ '^[0-9a-f]{64}$'
    or (p_request is null)=(p_user is null) then raise exception 'Not authorized'; end if;
  if not unfound_private.consume_rate('manual:issue',20,3600) then raise exception 'Rate limited'; end if;
  if p_request is not null then
    select * into r from unfound_private.access_requests where id=p_request and campus_id=p_campus for update;
    if not found or r.status='rejected' or r.linked_user is not null or exists(select 1 from auth.users where lower(email)=r.email)
      then raise exception 'Request unavailable'; end if;
    update unfound_private.manual_invitations set status='revoked' where request_id=p_request and status='issued';
    if exists(select 1 from unfound_private.manual_invitations where request_id=p_request and status='redeeming')
      then raise exception 'Redemption in progress'; end if;
    update unfound_private.access_requests set status='approved',reviewed_by=auth.uid(),reviewed_at=now(),delivery='none'
      where id=p_request;
    insert into unfound_private.manual_invitations(token_hash,campus_id,request_id,kind,issued_by)
      values(p_hash,p_campus,p_request,'creator',auth.uid()) returning id,expires_at into iid,expiry;
  else
    if p_user=auth.uid() or exists(select 1 from unfound_private.campus_roles where user_id=p_user)
      or not exists(select 1 from public.memberships where user_id=p_user and campus_id=p_campus and status='verified')
      then raise exception 'Recovery unavailable'; end if;
    update unfound_private.manual_invitations set status='revoked' where target_user=p_user and campus_id=p_campus
      and kind='recovery' and status='issued';
    if exists(select 1 from unfound_private.manual_invitations where target_user=p_user and campus_id=p_campus and status='redeeming')
      then raise exception 'Redemption in progress'; end if;
    insert into unfound_private.manual_invitations(token_hash,campus_id,target_user,kind,issued_by)
      values(p_hash,p_campus,p_user,'recovery',auth.uid()) returning id,expires_at into iid,expiry;
  end if;
  return jsonb_build_object('id',iid,'expires_at',expiry);
end $$;

create function public.admin_manual_invitations(p_campus uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not unfound_private.is_admin(p_campus) then raise exception 'Not authorized'; end if;
  return coalesce((select jsonb_agg(to_jsonb(x)) from (
    select id,request_id,target_user,kind,case when status='issued' and expires_at<=now() then 'expired' else status end as status,
      expires_at,created_at from unfound_private.manual_invitations where campus_id=p_campus order by created_at desc limit 200
  ) x),'[]'::jsonb);
end $$;
create function public.admin_revoke_manual_invitation(p_campus uuid,p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not unfound_private.is_admin(p_campus) then raise exception 'Not authorized'; end if;
  update unfound_private.manual_invitations set status='revoked' where id=p_id and campus_id=p_campus and status='issued';
  if not found then raise exception 'Invitation unavailable'; end if;
end $$;

-- Consumes the token before calling Auth. An interrupted operation never grants access.
create function public.begin_manual_redemption(p_hash text,p_network text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare i unfound_private.manual_invitations; email text;
begin
  if p_hash is null or p_hash !~ '^[0-9a-f]{64}$' or p_network is null or p_network !~ '^[0-9a-f]{64}$'
    then return jsonb_build_object('error','denied'); end if;
  if not unfound_private.guest_rate('redemption:global','all',3600,100)
    or not unfound_private.guest_rate('redemption:network',p_network,3600,15) then
    return jsonb_build_object('error','limited'); end if;
  select * into i from unfound_private.manual_invitations where token_hash=p_hash for update;
  if not found or i.status<>'issued' or i.expires_at<=now() then return jsonb_build_object('error','denied'); end if;
  if i.kind='creator' then
    select r.email into email from unfound_private.access_requests r
      where r.id=i.request_id and r.campus_id=i.campus_id and r.status='approved' and r.linked_user is null;
    if email is null or exists(select 1 from auth.users u where lower(u.email)=email) then return jsonb_build_object('error','denied'); end if;
  else
    if exists(select 1 from unfound_private.campus_roles where user_id=i.target_user)
      or not exists(select 1 from public.memberships where user_id=i.target_user and campus_id=i.campus_id and status='verified')
      then return jsonb_build_object('error','denied'); end if;
  end if;
  update unfound_private.manual_invitations set status='redeeming' where id=i.id;
  return jsonb_build_object('id',i.id,'kind',i.kind,'email',email,'user',i.target_user);
end $$;

create function public.finish_manual_redemption(p_id uuid,p_user uuid,p_success boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare i unfound_private.manual_invitations; r unfound_private.access_requests;
begin
  select * into i from unfound_private.manual_invitations where id=p_id for update;
  if not found or i.status<>'redeeming' then return false; end if;
  if not p_success then
    update unfound_private.manual_invitations set status='failed' where id=i.id; return false;
  end if;
  if i.kind='creator' then
    select * into r from unfound_private.access_requests where id=i.request_id for update;
    if not found or r.status<>'approved' or r.linked_user is not null or not exists(
      select 1 from auth.users u where u.id=p_user and lower(u.email)=r.email
        and u.raw_app_meta_data->>'unfound_invitation_id'=i.id::text) then return false; end if;
    insert into unfound_private.student_registry(campus_id,user_id,student_id) values(i.campus_id,p_user,r.student_id);
    insert into public.memberships(user_id,campus_id,status,verified_at) values(p_user,i.campus_id,'verified',now());
    insert into unfound_private.creator_attestations(user_id,campus_id,verified_by,invitation_id)
      values(p_user,i.campus_id,i.issued_by,i.id);
    update public.profiles set display_name=r.full_name where user_id=p_user;
    update unfound_private.access_requests set linked_user=p_user where id=r.id;
  elsif p_user is distinct from i.target_user then return false;
  end if;
  update unfound_private.manual_invitations set status='redeemed',redeemed_at=now() where id=i.id;
  return true;
end $$;
revoke all on function public.admin_issue_manual_invitation(uuid,uuid,uuid,text),
  public.admin_manual_invitations(uuid),public.admin_revoke_manual_invitation(uuid,uuid),
  public.begin_manual_redemption(text,text),public.finish_manual_redemption(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.admin_issue_manual_invitation(uuid,uuid,uuid,text),
  public.admin_manual_invitations(uuid),public.admin_revoke_manual_invitation(uuid,uuid) to authenticated;
grant execute on function public.begin_manual_redemption(text,text),public.finish_manual_redemption(uuid,uuid,boolean) to service_role;
