-- One Gmail login may hold up to two profiles (for example a parent managing a
-- son and a daughter). Existing accounts above the cap keep their profiles;
-- the cap only blocks adding or moving another one.

begin;

create or replace function public.enforce_profile_cap()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if (
    select count(*) from public.profiles p
    where p.created_by = new.created_by
      and (tg_op = 'INSERT' or p.id <> new.id)
  ) >= 2 then
    raise exception 'profile account cap';
  end if;
  return new;
end;
$$;

commit;
