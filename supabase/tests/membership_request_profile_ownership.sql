-- Run against an empty disposable PostgreSQL database.
-- psql -v ON_ERROR_STOP=1 -f supabase/tests/membership_request_profile_ownership.sql
create role authenticated;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$
  select current_setting('fixture.uid', true)::uuid
$$;
create function public.fixture_id(n int) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid
$$;
create table public.app_users (id uuid primary key, welcome_days int, staff boolean default false);
create table public.profiles (
  id uuid primary key, created_by uuid not null references public.app_users, created_at timestamptz not null default now()
);
create function public.is_staff() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.app_users where id = auth.uid() and staff)
$$;
create function public.owns_profile(p uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = p and created_by = auth.uid())
$$;
insert into public.app_users (id, staff) values (fixture_id(1), false), (fixture_id(2), false), (fixture_id(3), true);
insert into public.profiles (id, created_by) values (fixture_id(11), fixture_id(1)), (fixture_id(12), fixture_id(2));

\ir ../migrations/046_membership.sql
\ir ../migrations/082_membership_per_profile.sql

insert into public.memberships (id, user_id, plan_code, source, status)
values (fixture_id(21), fixture_id(1), 'silver', 'request', 'pending');

\ir ../migrations/099_membership_request_profile_ownership.sql

grant usage on schema auth to authenticated;
grant select, insert, update on public.memberships to authenticated;
begin;
set role authenticated;
select set_config('fixture.uid', fixture_id(1)::text, true);

do $$
begin
  insert into public.memberships (id, user_id, profile_id, plan_code, source, status)
  values (fixture_id(22), fixture_id(1), fixture_id(11), 'silver', 'request', 'pending');

  update public.memberships set plan_code = 'gold' where id = fixture_id(22);
  if not found then raise exception 'An owner must be able to revise their request'; end if;

  if not exists (select 1 from public.memberships where id = fixture_id(21)) then
    raise exception 'Legacy requests must remain visible';
  end if;
  update public.memberships set plan_code = 'gold' where id = fixture_id(21);
  if found then raise exception 'An unassigned legacy request must only be editable by staff'; end if;

  begin
    insert into public.memberships (user_id, profile_id, plan_code, source, status)
    values (fixture_id(1), fixture_id(12), 'silver', 'request', 'pending');
    raise exception 'A new request must belong to an owned profile';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.memberships (user_id, plan_code, source, status)
    values (fixture_id(1), 'silver', 'request', 'pending');
    raise exception 'A new request must have a profile';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.memberships set profile_id = fixture_id(12) where id = fixture_id(22);
    raise exception 'A revised request must stay with an owned profile';
  exception when insufficient_privilege then null;
  end;
end;
$$;

select set_config('fixture.uid', fixture_id(3)::text, true);
do $$
begin
  update public.memberships set status = 'cancelled' where id = fixture_id(21);
  if not found then raise exception 'Staff must still be able to resolve legacy requests'; end if;
  update public.memberships set status = 'active' where id = fixture_id(22);
  if not found then raise exception 'Staff must still be able to approve owned requests'; end if;
end;
$$;
rollback;
