-- Keep invitation audit events and all invitations referenced by active attestations.
create function public.prune_manual_invitations() returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  delete from unfound_private.manual_invitations i
    where ((i.status='issued' and i.expires_at<now()-interval '30 days')
      or (i.status in ('revoked','failed') and i.created_at<now()-interval '30 days'))
      and not exists (select 1 from unfound_private.creator_attestations a where a.invitation_id=i.id);
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.prune_manual_invitations() from public, anon, authenticated;
grant execute on function public.prune_manual_invitations() to service_role;
