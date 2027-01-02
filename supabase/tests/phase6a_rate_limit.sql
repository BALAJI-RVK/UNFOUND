-- Run as a trusted operator. All counter changes are rolled back. The random
-- digest avoids touching any visitor's network counter.
begin;
do $$
declare
  network text := md5(gen_random_uuid()::text) || md5(gen_random_uuid()::text);
  window_start timestamptz := to_timestamp(floor(extract(epoch from now()) / 3600) * 3600);
  first_result jsonb;
  limited_result jsonb;
begin
  insert into unfound_private.guest_windows(scope,digest,window_start,attempts)
    values ('network:open',network,window_start,119);
  first_result := public.guest_operation('open',network,network,'{}'::jsonb);
  limited_result := public.guest_operation('open',network,network,'{}'::jsonb);
  if first_result->>'eligibility' is distinct from 'uncertain' or limited_result->>'error' is distinct from 'limited' then
    raise exception 'Guest rate or provisional eligibility check failed';
  end if;
end $$;
rollback;
