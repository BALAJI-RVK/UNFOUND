-- Read-only verification. No student identifiers or image keys are returned.
select jsonb_build_object(
  'image_uploads_rls',(select relrowsecurity from pg_class where oid='unfound_private.image_uploads'::regclass),
  'client_can_read_uploads',has_table_privilege('authenticated','unfound_private.image_uploads','select'),
  'client_can_finalize',has_function_privilege('authenticated','public.finish_image_upload(uuid,uuid,integer,integer,integer,text)','execute'),
  'client_can_authorize_reads',has_function_privilege('authenticated','public.authorize_image_read(uuid,uuid)','execute'),
  'buckets',(select jsonb_agg(jsonb_build_object('id',id,'public',public,'limit',file_size_limit,'mime',allowed_mime_types)
    order by id) from storage.buckets where id in ('treasure-photos','discovery-proofs','avatars')),
  'test_users',(select count(*) from auth.users where email like 'unfound-%@example.invalid'),
  'test_universities',(select count(*) from public.universities where name like 'UNFOUND fictional %'),
  'uploads',(select count(*) from unfound_private.image_uploads),
  'assets',(select count(*) from unfound_private.assets),
  'storage_objects',(select count(*) from storage.objects where bucket_id in ('treasure-photos','discovery-proofs','avatars')),
  'approved_areas',(select count(*) from unfound_private.approved_areas),
  'real_campus_provisional',(select boundary_status='provisional' and not placement_policy_approved
    from public.campuses where id='10000000-0000-4000-8000-000000000002')
);
