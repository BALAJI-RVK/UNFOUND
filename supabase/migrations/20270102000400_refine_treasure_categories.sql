-- Keep historical categories intact. The read model maps them to the four
-- current labels, while new or changed categories must use the current set.
alter table public.treasures drop constraint treasures_category_check;
alter table public.treasures add constraint treasures_category_check
  check (category in ('Letters','Stories','Art','Objects','Ceramic','Print','Sculpture','Metalwork','Books'));

create function unfound_private.require_current_category() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op='UPDATE' and new.category=old.category then return new; end if;
  if new.category not in ('Letters','Stories','Art','Objects') then
    raise exception 'Choose a current treasure category';
  end if;
  return new;
end $$;
revoke all on function unfound_private.require_current_category() from public,anon,authenticated;
create trigger require_current_category before insert or update of category on public.treasures
  for each row execute function unfound_private.require_current_category();
