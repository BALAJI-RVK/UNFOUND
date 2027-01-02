-- Record manual invitation lifecycle events without storing tokens or passwords.
alter table unfound_private.onboarding_audit drop constraint onboarding_audit_event_check;
alter table unfound_private.onboarding_audit add constraint onboarding_audit_event_check check (event in (
  'submitted','approved','rejected','invitation_accepted','invitation_failed','existing_account','suspended','bootstrap',
  'manual_issued','manual_revoked','manual_started','manual_redeemed','manual_failed'));
alter table unfound_private.onboarding_audit add column invitation_id uuid;

create function unfound_private.audit_manual_invitation() returns trigger
language plpgsql security definer set search_path = '' as $$
declare e text; actor uuid;
begin
  if tg_op='INSERT' then
    e := 'manual_issued'; actor := new.issued_by;
  elsif new.status is distinct from old.status then
    if new.status in ('redeeming','redeemed') and not exists (
      select 1 from unfound_private.campus_roles r join public.memberships m
        on m.user_id=r.user_id and m.campus_id=r.campus_id join auth.users u on u.id=r.user_id
      where r.user_id=new.issued_by and r.campus_id=new.campus_id and r.role='admin'
        and m.status='verified' and (m.expires_at is null or m.expires_at>now())
        and u.email_confirmed_at is not null
    ) then raise exception 'Invitation issuer is no longer authorized'; end if;
    e := case new.status when 'redeeming' then 'manual_started' when 'redeemed' then 'manual_redeemed'
      when 'revoked' then 'manual_revoked' when 'failed' then 'manual_failed' end;
    if new.status='revoked' then actor := auth.uid(); end if;
  end if;
  if e is not null then
    insert into unfound_private.onboarding_audit(campus_id,actor_id,request_id,target_user,invitation_id,event)
      values(new.campus_id,actor,new.request_id,new.target_user,new.id,e);
  end if;
  return new;
end $$;
revoke all on function unfound_private.audit_manual_invitation() from public,anon,authenticated;
create trigger audit_manual_invitation after insert or update of status on unfound_private.manual_invitations
  for each row execute function unfound_private.audit_manual_invitation();
