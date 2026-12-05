-- Run against an empty disposable PostgreSQL database.
-- psql -v ON_ERROR_STOP=1 -f supabase/tests/one_open_verification_review.sql
begin;
create role authenticated;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$
  select current_setting('fixture.uid', true)::uuid
$$;
create function public.fixture_id(n int) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid
$$;
create table public.app_users (id uuid primary key);
create table public.profiles (id uuid primary key, created_by uuid not null references public.app_users);
alter table public.profiles enable row level security;
create policy own_profiles on public.profiles for select using (created_by = auth.uid());

\ir ../migrations/068_verification_case_workflow.sql
\ir ../migrations/094_verification_withdraw.sql

insert into public.app_users values (fixture_id(1)), (fixture_id(2));
insert into public.profiles values (fixture_id(100), fixture_id(1)), (fixture_id(101), fixture_id(2)), (fixture_id(102), fixture_id(1));
insert into public.profile_verification_cases (id, profile_id, requested_by, document_type, status, created_at) values
  (fixture_id(10), fixture_id(100), fixture_id(1), 'identity', 'in_review', now() - interval '3 hours'),
  (fixture_id(11), fixture_id(100), fixture_id(1), 'identity', 'requested', now()),
  (fixture_id(12), fixture_id(100), fixture_id(1), 'identity', 'approved', now() - interval '1 day'),
  (fixture_id(13), fixture_id(100), fixture_id(1), 'identity', 'rejected', now() - interval '2 days'),
  (fixture_id(14), fixture_id(101), fixture_id(1), 'identity', 'requested', now());

\ir ../migrations/098_one_open_verification_review.sql

do $$
begin
  if not exists (select 1 from public.profile_verification_cases where id = fixture_id(10) and status = 'in_review')
     or not exists (select 1 from public.profile_verification_cases where id = fixture_id(11) and status = 'expired' and evidence_delete_after <= now())
     or not exists (select 1 from public.profile_verification_cases where id = fixture_id(14) and status = 'expired')
     or not exists (select 1 from public.profile_verification_cases where id = fixture_id(12) and status = 'approved') then
    raise exception 'Open review, superseded evidence expiry, or approval history was not preserved correctly';
  end if;
  begin
    update public.profile_verification_cases set status = 'appealed' where id = fixture_id(13);
    raise exception 'Unexpectedly opened a second review by appeal';
  exception when unique_violation then null;
  end;
end;
$$;

grant usage on schema auth to authenticated;
grant select on public.profiles to authenticated;
grant select, insert on public.profile_verification_cases to authenticated;
set role authenticated;
select set_config('fixture.uid', fixture_id(1)::text, true);
do $$
begin
  begin
    insert into public.profile_verification_cases (profile_id, requested_by, document_type)
    values (fixture_id(100), fixture_id(1), 'identity');
    raise exception 'Unexpectedly opened a second review by request';
  exception when unique_violation then null;
  end;
  begin
    insert into public.profile_verification_cases (profile_id, requested_by, document_type)
    values (fixture_id(101), fixture_id(1), 'identity');
    raise exception 'Unexpectedly accepted a request for a different member';
  exception when insufficient_privilege then null;
  end;
  insert into public.profile_verification_cases (profile_id, requested_by, document_type)
  values (fixture_id(102), fixture_id(1), 'identity');
end;
$$;

reset role;
update public.profile_verification_cases set status = 'withdrawn' where id = fixture_id(10);
set role authenticated;
insert into public.profile_verification_cases (profile_id, requested_by, document_type)
values (fixture_id(100), fixture_id(1), 'identity');
rollback;
