-- Hosted verification fixtures must never appear in the public campus picker or
-- become eligible for guest sessions and real publication.
alter table public.campuses add column is_test_fixture boolean not null default false;
alter table public.campuses add constraint test_campus_stays_provisional check (
  not is_test_fixture or (boundary_status = 'provisional' and not placement_policy_approved)
);

create or replace function public.available_campuses()
returns table(id uuid, name text, university_name text)
language sql stable security definer set search_path = '' as $$
  select c.id,c.name,u.name from public.campuses c join public.universities u on u.id=c.university_id
  where auth.uid() is not null and (not c.is_test_fixture or unfound_private.is_member(c.id))
$$;

create or replace function public.request_membership(p_campus uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not exists(select 1 from public.campuses where id=p_campus and not is_test_fixture) then
    raise exception 'Not authorized';
  end if;
  insert into public.memberships(user_id,campus_id,status) values(auth.uid(),p_campus,'pending')
    on conflict(user_id,campus_id) do nothing;
end $$;
