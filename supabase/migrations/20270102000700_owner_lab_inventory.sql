-- The owner can clean up participant submissions without exposing private data.
create function public.owner_lab_inventory(p_offset integer default 0) returns setof jsonb
language plpgsql stable security definer set search_path = '' as $$
declare lab constant uuid:='10000000-0000-4000-8000-000000000003';
begin
  if not unfound_private.is_admin('10000000-0000-4000-8000-000000000002')
    or not unfound_private.is_admin(lab) then raise exception 'Not authorized'; end if;
  return query select jsonb_build_object('id',t.id,'title',t.title,'state',t.state)
    from public.treasures t where t.campus_id=lab
    order by t.created_at desc,t.id limit 100 offset greatest(0,least(p_offset,1000000));
end $$;
revoke all on function public.owner_lab_inventory(integer) from public,anon,authenticated;
grant execute on function public.owner_lab_inventory(integer) to authenticated;
