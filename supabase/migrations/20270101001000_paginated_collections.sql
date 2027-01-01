-- Page histories independently so large campus archives do not load in full.
create function public.campus_collection_page(p_campus uuid, p_scope text, p_offset integer, p_limit integer)
returns setof jsonb language sql stable security definer set search_path = '' as $$
  select unfound_private.treasure_card(t.id) || jsonb_build_object('my_claim_status',
    (select c.status from public.claims c where c.treasure_id=t.id and c.finder_id=auth.uid()
      order by c.created_at desc limit 1))
  from public.treasures t
  where t.campus_id=p_campus and unfound_private.is_member(p_campus) and (
    (p_scope='owned' and t.creator_id=auth.uid()) or
    (p_scope='all' and not t.hidden and exists(select 1 from public.claims c
      where c.treasure_id=t.id and c.status='confirmed')) or
    (p_scope='mine' and not t.hidden and exists(select 1 from public.claims c
      where c.treasure_id=t.id and c.finder_id=auth.uid())))
  order by t.created_at desc,t.id desc
  limit greatest(1,least(coalesce(p_limit,50),50)) offset greatest(0,coalesce(p_offset,0))
$$;

create function public.campus_treasure_detail(p_campus uuid, p_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select unfound_private.treasure_card(t.id) from public.treasures t
  where t.id=p_id and t.campus_id=p_campus and unfound_private.is_member(p_campus) and (
    t.creator_id=auth.uid() or (not t.hidden and (
      (t.state='active' and t.expires_at>now()) or exists(select 1 from public.claims c
        where c.treasure_id=t.id and (c.status='confirmed' or c.finder_id=auth.uid())))))
$$;

create function public.campus_stats(p_campus uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'created', (select count(*) from public.treasures t where t.campus_id=p_campus and t.creator_id=auth.uid()),
    'discovered', (select count(*) from public.claims c join public.treasures t on t.id=c.treasure_id
      where t.campus_id=p_campus and c.finder_id=auth.uid() and c.status='confirmed'))
  where unfound_private.is_member(p_campus)
$$;
revoke all on function public.campus_collection_page(uuid,text,integer,integer),
  public.campus_treasure_detail(uuid,uuid), public.campus_stats(uuid) from public, anon, authenticated;
grant execute on function public.campus_collection_page(uuid,text,integer,integer),
  public.campus_treasure_detail(uuid,uuid), public.campus_stats(uuid) to authenticated;
