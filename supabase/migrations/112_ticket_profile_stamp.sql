-- Stamp the working matrimonial profile on member support tickets.
-- Contact "name" stays who wrote in; profile_* is which match profile it belongs to.

alter table public.tickets
  add column if not exists profile_id uuid references public.profiles (id) on delete set null,
  add column if not exists profile_name text,
  add column if not exists profile_code text;

create index if not exists tickets_profile_id_idx on public.tickets (profile_id);

create or replace function public.stamp_ticket_profile()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_name text;
  v_code text;
  v_owner uuid;
begin
  if new.profile_id is null then
    new.profile_name := null;
    new.profile_code := null;
    return new;
  end if;

  -- Guests cannot attach a profile; signed-in tickets must own it.
  if new.created_by is null then
    new.profile_id := null;
    new.profile_name := null;
    new.profile_code := null;
    return new;
  end if;

  select p.subject_full_name, p.member_code, p.created_by
    into v_name, v_code, v_owner
  from public.profiles p
  where p.id = new.profile_id;

  if not found or v_owner is distinct from new.created_by then
    raise exception 'Ticket profile must belong to the sender' using errcode = '42501';
  end if;

  new.profile_name := nullif(btrim(coalesce(v_name, '')), '');
  new.profile_code := nullif(btrim(coalesce(v_code, '')), '');
  return new;
end;
$$;

drop trigger if exists stamp_ticket_profile on public.tickets;
create trigger stamp_ticket_profile
  before insert or update of profile_id, created_by on public.tickets
  for each row execute function public.stamp_ticket_profile();

revoke execute on function public.stamp_ticket_profile() from public, anon, authenticated;
