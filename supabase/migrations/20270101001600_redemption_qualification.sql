-- Qualify the login identifier to avoid a PL/pgSQL column/variable ambiguity.
create or replace function public.begin_manual_redemption(p_hash text,p_network text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare i unfound_private.manual_invitations; v_email text;
begin
  if p_hash is null or p_hash !~ '^[0-9a-f]{64}$' or p_network is null or p_network !~ '^[0-9a-f]{64}$'
    then return jsonb_build_object('error','denied'); end if;
  if not unfound_private.guest_rate('redemption:global','all',3600,100)
    or not unfound_private.guest_rate('redemption:network',p_network,3600,15) then
    return jsonb_build_object('error','limited'); end if;
  select * into i from unfound_private.manual_invitations where token_hash=p_hash for update;
  if not found or i.status<>'issued' or i.expires_at<=now() then return jsonb_build_object('error','denied'); end if;
  if i.kind='creator' then
    select r.email into v_email from unfound_private.access_requests r
      where r.id=i.request_id and r.campus_id=i.campus_id and r.status='approved' and r.linked_user is null;
    if v_email is null or exists(select 1 from auth.users u where lower(u.email)=v_email) then
      return jsonb_build_object('error','denied'); end if;
  else
    if exists(select 1 from unfound_private.campus_roles where user_id=i.target_user)
      or not exists(select 1 from public.memberships where user_id=i.target_user and campus_id=i.campus_id and status='verified')
      then return jsonb_build_object('error','denied'); end if;
  end if;
  update unfound_private.manual_invitations set status='redeeming' where id=i.id;
  return jsonb_build_object('id',i.id,'kind',i.kind,'email',v_email,'user',i.target_user);
end $$;
