-- Run against an empty disposable PostgreSQL database.
create role anon;
create role authenticated;
create role service_role;
create schema auth;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('fixture.uid', true), '')::uuid
$$;
create function public.fixture_id(n int) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid
$$;
\ir ../migrations/001_init.sql
\ir ../migrations/005_one_profile_member_id.sql
\ir ../migrations/031_last_seen.sql
\ir ../migrations/036_match_house.sql
\ir ../migrations/040_desk_tickets.sql
\ir ../migrations/042_ticket_resolution.sql
\ir ../migrations/046_membership.sql
\ir ../migrations/064_member_safety.sql
\ir ../migrations/066_profile_trust_tiers.sql
\ir ../migrations/068_verification_case_workflow.sql
\ir ../migrations/078_desk_ops_p0_p1.sql
\ir ../migrations/104_desk_queue_reads.sql
\ir ../migrations/105_desk_profile_review.sql

insert into auth.users (id, email) select fixture_id(n), n || '@example.test' from generate_series(1, 1207) n;
update public.app_users set role = 'admin' where id = fixture_id(1);
update public.app_users set role = 'service' where id = fixture_id(2);
insert into public.profiles (id, created_by, creator_relationship, profile_type, status, date_of_birth, subject_full_name, created_at, updated_at) values
  (fixture_id(2001), fixture_id(3), 'self', 'vadhu', 'active', '1993-01-01', 'Finished', '2026-11-30T18:29:00Z', '2026-11-30T18:29:00Z'),
  (fixture_id(2002), fixture_id(4), 'self', 'vara', 'draft', '1993-01-01', 'Draft', '2026-11-30T18:31:00Z', '2026-11-30T18:31:00Z'),
  (fixture_id(2003), fixture_id(1), 'self', 'vara', 'draft', '1993-01-01', 'Admin', '2026-11-01T00:00:00Z', '2026-11-01T00:00:00Z');

do $$
declare stats jsonb := public.desk_overview_counts('2026-11-30T20:00:00Z', 61);
begin
  if has_function_privilege('authenticated', 'public.desk_started_queue()', 'execute') then
    raise exception 'Only the server may request the aggregate queue';
  end if;
  if (select count(*) from public.desk_started_queue()) <> 1204
    or not exists (select from public.desk_started_queue() where id = fixture_id(4) and draft_id = fixture_id(2002))
    or exists (select from public.desk_started_queue() where id = fixture_id(3)) then
    raise exception 'Started must include accounts beyond the old cap and only unfinished member accounts';
  end if;
  if stats #>> '{profiles,today}' <> '1' or stats #>> '{profileMonths,2026-12}' <> '1'
    or stats #>> '{profileMonths,2026-11}' <> '2' then
    raise exception 'Overview must bucket by IST through the month boundary: %', stats;
  end if;
end;
$$;

begin;
insert into public.media (id, profile_id, kind, status, storage_path) values
  (fixture_id(2010), fixture_id(2002), 'photo', 'pending', 'fixture/pending.jpg'),
  (fixture_id(2011), fixture_id(2002), 'photo', 'rejected', 'fixture/rejected.jpg');
commit;

begin;
select set_config('fixture.uid', fixture_id(2)::text, true);
do $$
declare
  v timestamptz;
  admin_v timestamptz;
begin
  select updated_at into v from public.profiles where id = fixture_id(2002);
  select updated_at into admin_v from public.profiles where id = fixture_id(2003);
  if public.save_desk_profile_status(fixture_id(2003), admin_v, 'active', null) then
    raise exception 'A service operator must not change an admin profile';
  end if;
  if not public.save_desk_profile_status(fixture_id(2002), v, 'active', 'Reviewed') then
    raise exception 'Staff must be able to activate a member profile at the current version';
  end if;
  if not exists (select from public.media where id = fixture_id(2010) and status = 'approved')
    or not exists (select from public.media where id = fixture_id(2011) and status = 'rejected') then
    raise exception 'Activation must release pending media only';
  end if;
  if public.save_desk_profile_status(fixture_id(2002), v, 'hidden', null) then
    raise exception 'A stale version must not replace the first decision';
  end if;
end;
$$;
rollback;
