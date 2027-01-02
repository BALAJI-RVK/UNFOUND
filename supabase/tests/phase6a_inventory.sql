-- Read-only aggregate checks. Do not include account identifiers in reports.
select
  (select count(*) from public.campuses where is_test_fixture) as remaining_test_campuses,
  (select count(*) from auth.users where email like 'unfound-test-%@example.invalid') as remaining_test_users,
  (select count(*) from unfound_private.access_requests where email like 'unfound-test-%@example.invalid') as remaining_test_requests,
  (select count(*) from unfound_private.campus_roles r join public.memberships m
    on m.user_id=r.user_id and m.campus_id=r.campus_id
    where r.campus_id='10000000-0000-4000-8000-000000000002' and r.role='admin' and m.status='verified') as verified_real_admins,
  (select boundary_status from public.campuses where id='10000000-0000-4000-8000-000000000002') as real_boundary_status,
  (select placement_policy_approved from public.campuses where id='10000000-0000-4000-8000-000000000002') as real_placement_approved;
