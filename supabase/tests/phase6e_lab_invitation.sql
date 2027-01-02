-- Rollback-only invitation test. The fictional identities never access the real campus.
begin;
insert into auth.users(id,email,email_confirmed_at) values
 ('96510000-0000-4000-8000-000000000002','phase6e-student@example.invalid',now());
-- Use the existing authorized administrator solely as the transaction's caller.
-- No administrator records or real-campus memberships are created or changed.
select set_config('unfound.test_admin',(select r.user_id::text from unfound_private.campus_roles r
  where r.campus_id='10000000-0000-4000-8000-000000000002' and r.role='admin'
    and unfound_private.member_for(r.user_id,r.campus_id) limit 1),true) is not null as authorized_admin_available;
create temporary table invite_result(v jsonb);
grant select,insert on invite_result to authenticated;
set local role authenticated;
select set_config('request.jwt.claim.sub','96510000-0000-4000-8000-000000000002',true);
do $$ begin
  begin perform public.admin_issue_lab_invitation('phase6e-invite@example.invalid',repeat('a',64));
    raise exception 'Non-admin issued invitation'; exception when raise_exception then
      if sqlerrm<>'Not authorized' then raise; end if; end;
end $$;
select set_config('request.jwt.claim.sub',current_setting('unfound.test_admin'),true) is not null as using_authorized_admin;
insert into invite_result select public.admin_issue_lab_invitation('phase6e-invite@example.invalid',repeat('a',64));
reset role;
do $$ declare r jsonb; begin
  r:=public.begin_manual_redemption(repeat('a',64),repeat('b',64));
  if r->>'kind'<>'lab' then raise exception 'Lab redemption denied'; end if;
  insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data) values
    ('96510000-0000-4000-8000-000000000003','phase6e-invite@example.invalid',now(),
      jsonb_build_object('unfound_invitation_id',r->>'id'));
  if not public.finish_manual_redemption((r->>'id')::uuid,'96510000-0000-4000-8000-000000000003',true)
    then raise exception 'Lab activation failed'; end if;
  if public.begin_manual_redemption(repeat('a',64),repeat('b',64))->>'error'<>'denied'
    then raise exception 'Invitation replay accepted'; end if;
  if not unfound_private.member_for('96510000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000003')
    or unfound_private.member_for('96510000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000002')
    or exists(select 1 from unfound_private.campus_roles where user_id='96510000-0000-4000-8000-000000000003')
    then raise exception 'Lab identity escaped scope'; end if;
  perform set_config('request.jwt.claim.sub','96510000-0000-4000-8000-000000000003',true);
  if (public.campus_access('10000000-0000-4000-8000-000000000003')->>'can_publish')::boolean
    then raise exception 'Explorer can publish'; end if;
  begin
    perform public.publish_treasure_once('10000000-0000-4000-8000-000000000003','96610000-0000-4000-8000-000000000001',
      jsonb_build_object('title','Fictional blocked test','description','Fictional test object.',
        'category','Letters','difficulty','Easy','placement_type','indoor',
        'building_id','30000000-0000-4000-8000-000000000003','floor_id','40000000-0000-4000-8000-000000000003',
        'safe_placement_confirmed',true,'expires_at',now()+interval '1 day','clues',jsonb_build_array('Public hall')));
    raise exception 'Explorer published';
  exception when raise_exception then if sqlerrm<>'Publication not authorized' then raise; end if; end;
end $$;
rollback;
