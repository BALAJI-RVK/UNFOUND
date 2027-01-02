-- New manual lab invitations grant exploration and claims, without publication rights.
alter table unfound_private.lab_test_identities add column explorer_only boolean not null default false;

create function unfound_private.guard_lab_explorer_publication() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists(select 1 from unfound_private.lab_test_identities x where x.user_id=new.creator_id and x.explorer_only)
    then raise exception 'Publication not authorized'; end if;
  return new;
end $$;
create trigger guard_lab_explorer_publication before insert on public.treasures
  for each row execute function unfound_private.guard_lab_explorer_publication();
revoke all on function unfound_private.guard_lab_explorer_publication() from public,anon,authenticated;

create or replace function public.campus_access(p_campus uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'member', unfound_private.is_member(p_campus),
    'admin', unfound_private.is_admin(p_campus),
    'can_publish', unfound_private.is_member(p_campus) and not exists(
      select 1 from unfound_private.lab_test_identities x where x.user_id=auth.uid() and x.explorer_only
    ) and exists(select 1 from public.campuses c where c.id=p_campus
      and c.boundary_status='approved' and c.placement_policy_approved),
    'status', (select m.status from public.memberships m where m.user_id=auth.uid() and m.campus_id=p_campus))
  where auth.uid() is not null
$$;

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
    insert into unfound_private.lab_test_identities(user_id,expires_at,explorer_only) values(p_user,now()+interval '7 days',true);
    insert into unfound_private.owner_lab_access(user_id,granted_by) values(p_user,i.issued_by);
    insert into public.memberships(user_id,campus_id,status,verified_at,expires_at)
      values(p_user,i.campus_id,'verified',now(),now()+interval '7 days');
  elsif p_user is distinct from i.target_user then return false;
  end if;
  update unfound_private.manual_invitations set status='redeemed',redeemed_at=now() where id=i.id;
  return true;
end $$;
