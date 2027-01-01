-- No direct client uploads or reads. Phase 4B trusted handlers will validate
-- and re-encode images before registering assets or issuing short-lived URLs.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
  ('treasure-photos','treasure-photos',false,150000,array['image/webp']),
  ('discovery-proofs','discovery-proofs',false,150000,array['image/webp']),
  ('avatars','avatars',false,30000,array['image/webp']);
-- Restrictive policies also prevent older permissive policies from opening
-- these buckets to browser roles. Service-role handlers bypass RLS.
create policy unfound_storage_browser_deny on storage.objects as restrictive
  for all to anon, authenticated
  using (bucket_id not in ('treasure-photos','discovery-proofs','avatars'))
  with check (bucket_id not in ('treasure-photos','discovery-proofs','avatars'));
