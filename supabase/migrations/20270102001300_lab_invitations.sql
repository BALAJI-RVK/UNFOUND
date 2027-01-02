-- Manual, single-use invitations for the isolated owner lab only.
-- These accounts never receive a real-campus membership or an administrator role.
alter table unfound_private.manual_invitations add column lab_email text;
alter table unfound_private.manual_invitations drop constraint manual_invitations_kind_check;
alter table unfound_private.manual_invitations drop constraint manual_invitations_check;
alter table unfound_private.manual_invitations add constraint manual_invitation_target check (
  (kind='creator' and target_user is null and lab_email is null)
  or (kind='recovery' and request_id is null and target_user is not null and lab_email is null)
  or (kind='lab' and campus_id='10000000-0000-4000-8000-000000000003'
    and request_id is null and target_user is null and lab_email is not null
    and char_length(lab_email)<=254 and lab_email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')
);
create unique index one_active_lab_invitation on unfound_private.manual_invitations(lab_email)
  where kind='lab' and status in ('issued','redeeming');

create function public.admin_issue_lab_invitation(p_email text,p_hash text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare e text:=lower(btrim(p_email)); iid uuid; expiry timestamptz;
begin
  if not unfound_private.is_admin('10000000-0000-4000-8000-000000000002')
    or e is null or char_length(e)>254 or e !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    or p_hash is null or p_hash !~ '^[0-9a-f]{64}$' then raise exception 'Not authorized'; end if;
  if not unfound_private.consume_rate('manual:lab-issue',20,3600) then raise exception 'Rate limited'; end if;
  if exists(select 1 from auth.users u where lower(u.email)=e) then raise exception 'Account unavailable'; end if;
  update unfound_private.manual_invitations set status='revoked'
    where kind='lab' and lab_email=e and status='issued';
  if exists(select 1 from unfound_private.manual_invitations where kind='lab' and lab_email=e and status='redeeming')
    then raise exception 'Redemption in progress'; end if;
  insert into unfound_private.manual_invitations(token_hash,campus_id,kind,issued_by,lab_email)
    values(p_hash,'10000000-0000-4000-8000-000000000003','lab',auth.uid(),e)
    returning id,expires_at into iid,expiry;
  return jsonb_build_object('id',iid,'expires_at',expiry);
end $$;
revoke all on function public.admin_issue_lab_invitation(text,text) from public,anon,authenticated;
grant execute on function public.admin_issue_lab_invitation(text,text) to authenticated;

-- Allow shared campus networks while preserving the global redemption cap.
create or replace function public.begin_manual_redemption(p_hash text,p_network text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare i unfound_private.manual_invitations; v_email text;
begin
  if p_hash is null or p_hash !~ '^[0-9a-f]{64}$' or p_network is null or p_network !~ '^[0-9a-f]{64}$'
    then return jsonb_build_object('error','denied'); end if;
  if not unfound_private.guest_rate('redemption:global','all',3600,100)
    or not unfound_private.guest_rate('redemption:network',p_network,3600,60) then
    return jsonb_build_object('error','limited'); end if;
  select * into i from unfound_private.manual_invitations where token_hash=p_hash for update;
  if not found or i.status<>'issued' or i.expires_at<=now() then return jsonb_build_object('error','denied'); end if;
  if i.kind='creator' then
    select r.email into v_email from unfound_private.access_requests r
      where r.id=i.request_id and r.campus_id=i.campus_id and r.status='approved' and r.linked_user is null;
    if v_email is null or exists(select 1 from auth.users u where lower(u.email)=v_email) then
      return jsonb_build_object('error','denied'); end if;
  elsif i.kind='lab' then
    v_email:=i.lab_email;
    if v_email is null or exists(select 1 from auth.users u where lower(u.email)=v_email)
      or not unfound_private.member_for(i.issued_by,'10000000-0000-4000-8000-000000000002')
      or not exists(select 1 from unfound_private.campus_roles r where r.user_id=i.issued_by
        and r.campus_id='10000000-0000-4000-8000-000000000002' and r.role='admin')
      then return jsonb_build_object('error','denied'); end if;
  else
    if exists(select 1 from unfound_private.campus_roles where user_id=i.target_user)
      or not exists(select 1 from public.memberships where user_id=i.target_user and campus_id=i.campus_id and status='verified')
      then return jsonb_build_object('error','denied'); end if;
  end if;
  update unfound_private.manual_invitations set status='redeeming' where id=i.id;
  return jsonb_build_object('id',i.id,'kind',i.kind,'email',v_email,'user',i.target_user);
end $$;

create or replace function public.finish_manual_redemption(p_id uuid,p_user uuid,p_success boolean) returns boolean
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
  elsif i.kind='lab' then
    if not exists(select 1 from auth.users u where u.id=p_user and lower(u.email)=i.lab_email
      and u.email_confirmed_at is not null and u.raw_app_meta_data->>'unfound_invitation_id'=i.id::text)
      or exists(select 1 from public.memberships m where m.user_id=p_user)
      or exists(select 1 from unfound_private.campus_roles role_row where role_row.user_id=p_user)
      or not unfound_private.member_for(i.issued_by,'10000000-0000-4000-8000-000000000002')
      or not exists(select 1 from unfound_private.campus_roles role_row where role_row.user_id=i.issued_by
        and role_row.campus_id='10000000-0000-4000-8000-000000000002' and role_row.role='admin')
      then return false; end if;
    insert into unfound_private.lab_test_identities(user_id,expires_at) values(p_user,now()+interval '7 days');
    insert into unfound_private.owner_lab_access(user_id,granted_by) values(p_user,i.issued_by);
    insert into public.memberships(user_id,campus_id,status,verified_at,expires_at)
      values(p_user,i.campus_id,'verified',now(),now()+interval '7 days');
  elsif p_user is distinct from i.target_user then return false;
  end if;
  update unfound_private.manual_invitations set status='redeemed',redeemed_at=now() where id=i.id;
  return true;
end $$;
