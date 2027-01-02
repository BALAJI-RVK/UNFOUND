-- Charge the caller before looking up a target, and only lock an authorized active listing.
create or replace function public.claim_treasure(p_treasure uuid,p_code text,p_proof uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare t public.treasures%rowtype; cid uuid; s text;
begin
  if auth.uid() is null then raise exception 'Not authorized'; end if;
  if not unfound_private.consume_rate('claim:user',20,3600) then
    return jsonb_build_object('ok',false,'error','Try again later'); end if;
  select * into t from public.treasures where id=p_treasure
    and unfound_private.is_member(campus_id) and creator_id<>auth.uid()
    and state='active' and not hidden and expires_at>now() for update;
  if not found then return jsonb_build_object('ok',false,'error','Unable to claim treasure'); end if;
  if not unfound_private.claim_budget(t.id) then
    return jsonb_build_object('ok',false,'error','Try again later'); end if;
  if not unfound_private.code_matches(t.id,p_code) then
    return jsonb_build_object('ok',false,'error','Unable to claim treasure'); end if;
  if p_proof is not null and not exists(select 1 from unfound_private.assets where id=p_proof
    and owner_id=auth.uid() and bucket='discovery-proofs' and validated_at is not null) then
    return jsonb_build_object('ok',false,'error','Unable to claim treasure'); end if;
  update public.claims set status='rejected',reviewed_at=now()
    where treasure_id=t.id and status='pending' and created_at<now()-interval '24 hours';
  if exists(select 1 from public.claims where treasure_id=t.id and status in ('pending','confirmed')) then
    return jsonb_build_object('ok',false,'error','Unable to claim treasure'); end if;
  s:=case when t.requires_confirmation then 'pending' else 'confirmed' end;
  insert into public.claims(treasure_id,finder_id,proof_id,status) values(t.id,auth.uid(),p_proof,s) returning id into cid;
  if s='confirmed' then update public.treasures set state='claimed',updated_at=now() where id=t.id; end if;
  return jsonb_build_object('ok',true,'claim_id',cid,'status',s);
end $$;
revoke all on function public.claim_treasure(uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.claim_treasure(uuid,text,uuid) to authenticated;
