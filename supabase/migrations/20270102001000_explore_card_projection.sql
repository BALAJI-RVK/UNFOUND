-- Explore previously built its own projection, omitting verified building positions.
-- Use the same private projection as detail, archive and guest reads.
create or replace function public.explore_treasures(p_campus uuid)
returns setof jsonb language sql stable security definer set search_path = '' as $$
  select unfound_private.treasure_card(t.id) from public.treasures t
  where t.campus_id=p_campus and unfound_private.is_member(p_campus)
    and not t.hidden and t.state='active' and t.expires_at>now()
$$;
revoke all on function public.explore_treasures(uuid) from public,anon,authenticated;
grant execute on function public.explore_treasures(uuid) to authenticated;
