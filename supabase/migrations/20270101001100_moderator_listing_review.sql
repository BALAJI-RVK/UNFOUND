-- A campus moderator can inspect a listing with an open report even when
-- it has expired or been marked missing. Other members retain the old scope.
create or replace function public.campus_treasure_detail(p_campus uuid, p_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select unfound_private.treasure_card(t.id) from public.treasures t
  where t.id=p_id and t.campus_id=p_campus and unfound_private.is_member(p_campus) and (
    t.creator_id=auth.uid() or (not t.hidden and (
      (t.state='active' and t.expires_at>now()) or exists(select 1 from public.claims c
        where c.treasure_id=t.id and (c.status='confirmed' or c.finder_id=auth.uid()))))
    or (unfound_private.is_admin(p_campus) and exists(select 1 from public.reports r
      where r.treasure_id=t.id and r.status='open')))
$$;
-- CREATE OR REPLACE retains the explicit grants from migration 010.
