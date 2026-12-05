-- Run against an empty disposable PostgreSQL database:
-- psql -v ON_ERROR_STOP=1 -f supabase/tests/desk_renewals.sql
create role anon;
create role authenticated;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('fixture.uid', true), '')::uuid
$$;
create function public.fixture_id(n int) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid
$$;
create table public.app_users (
  id uuid primary key, role text not null, welcome_days int, display_name text, email text
);
create table public.profiles (
  id uuid primary key, created_by uuid not null references public.app_users, created_at timestamptz not null,
  member_code text, subject_full_name text, subject_mobile text, trust_review_note text
);
create table public.notices (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references public.app_users,
  kind text not null, title text not null, body text not null, href text, read_at timestamptz,
  for_profile_id uuid references public.profiles, match_profile_id uuid references public.profiles
);
create table public.audit_events (
  actor_user_id uuid, actor_role text, action text, entity_type text, entity_id text
);
create function public.is_staff() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.app_users where id = auth.uid() and role in ('admin', 'service'))
$$;

\ir ../migrations/046_membership.sql
\ir ../migrations/082_membership_per_profile.sql
\ir ../migrations/102_desk_renewals.sql

begin;
set local time zone 'America/New_York';
insert into public.app_users (id, role, welcome_days) values
  (fixture_id(1), 'member', 61), (fixture_id(2), 'service', 61), (fixture_id(3), 'admin', 61),
  (fixture_id(4), 'member', 2), (fixture_id(5), 'member', 0), (fixture_id(6), 'member', null),
  (fixture_id(7), 'member', 70);
insert into public.profiles (id, created_by, created_at, trust_review_note)
select fixture_id(id), fixture_id(owner),
  date_trunc('milliseconds', now()) - age * interval '24 hours', note
from (values
  (11, 1, 80, null), (12, 1, 45, 'Keep this moderation note.'),
  (13, 2, 100, null), (14, 3, 100, null),
  (15, 4, 1, null), (16, 4, 10, null), (17, 5, 59, null), (18, 6, 61, null),
  (19, 7, 63, null)
) as p(id, owner, age, note);
insert into public.memberships (id, user_id, profile_id, plan_code, source, status, ends_at)
select fixture_id(id), fixture_id(owner), fixture_id(profile), plan, 'grant', status,
  date_trunc('milliseconds', now()) + end_days * interval '24 hours'
from (values
  (21, 1, 11, 'silver', 'active', 30), (22, 1, null, 'gold', 'active', 5),
  (23, 1, 12, 'silver', 'active', null), (24, 4, 15, 'gold', 'active', -10),
  (25, 4, 16, 'gold', 'active', -100), (26, 5, 17, 'silver', 'cancelled', -30),
  (27, 6, 18, 'gold', 'pending', 2), (28, 1, null, 'silver', 'active', -20)
) as m(id, owner, profile, plan, status, end_days);
insert into public.app_users (id, role, welcome_days)
select fixture_id(i), 'member', 2 from generate_series(1000, 3206) i;
insert into public.profiles (id, created_by, created_at)
select fixture_id(i), fixture_id(i), now() - interval '7200 hours' from generate_series(1000, 3206) i;
insert into public.memberships (id, user_id, profile_id, plan_code, source, status, ends_at)
select fixture_id(i), fixture_id(i), fixture_id(i), 'silver', 'grant', 'active', now() - interval '4800 hours'
from generate_series(1000, 3206) i;

do $$
declare at_time timestamptz := date_trunc('milliseconds', now());
begin
  if has_function_privilege('anon', 'public.list_desk_renewals(text, integer)', 'execute')
    or has_function_privilege('anon', 'public.send_desk_renewal_alerts(text, uuid[], uuid)', 'execute')
    or has_function_privilege('authenticated', 'public.desk_renewal_candidates(text, timestamptz, uuid[])', 'execute')
  then raise exception 'private or staff-only RPC exposed'; end if;

  if (select array_agg(c.profile_id order by c.profile_id) from desk_renewal_candidates('ending', at_time, null) c)
    is distinct from array[fixture_id(12), fixture_id(15), fixture_id(17), fixture_id(19)]
  then raise exception 'ending filter missed custom gifts, the exact 7-day limit, or legacy coverage'; end if;
  if (select ends_at from desk_renewal_candidates('expired', at_time, array[fixture_id(18)]))
    is distinct from at_time
  then raise exception 'exact-now deadline must be expired and a null welcome span defaults to 61'; end if;
  if (select ends_at from desk_renewal_candidates('expired', at_time, array[fixture_id(16)]))
    is distinct from at_time - interval '2400 hours'
  then raise exception 'ended active paid coverage takes precedence after welcome also expires'; end if;
  if (select plan_code from desk_renewal_candidates('both', at_time, array[fixture_id(12)]))
    is distinct from 'gold'
  then raise exception 'only dated active paid rows qualify; latest legacy row must be used'; end if;
end;
$$;

set local role authenticated;
select set_config('fixture.uid', fixture_id(1)::text, true);
do $$
begin
  begin
    perform list_desk_renewals('both', 1);
    raise exception 'member could list renewals';
  exception when insufficient_privilege then null;
  end;
  begin
    perform send_desk_renewal_alerts('both', array[fixture_id(12)], fixture_id(31));
    raise exception 'member could send a renewal';
  exception when insufficient_privilege then null;
  end;
end;
$$;

select set_config('fixture.uid', fixture_id(2)::text, true);
do $$
declare first_page jsonb; second_page jsonb; last_page jsonb; sent jsonb;
begin
  first_page := list_desk_renewals('both', 1);
  second_page := list_desk_renewals('expired', 2);
  last_page := list_desk_renewals('both', 2147483647);
  if (first_page->>'total')::int <> 2213 or jsonb_array_length(first_page->'rows') <> 20
    or (first_page #>> '{rows,0,profileId}')::uuid <> fixture_id(1000)
    or (second_page->>'total')::int <> 2209 or (second_page #>> '{rows,0,profileId}')::uuid <> fixture_id(1020)
    or (last_page->>'page')::int <> 111 or jsonb_array_length(last_page->'rows') <> 13
  then raise exception 'renewal count, tie-breaking or pagination is incorrect'; end if;

  select jsonb_object_agg(profile_id::text, outcome) into sent from send_desk_renewal_alerts('ending', array[
    fixture_id(11), fixture_id(12), fixture_id(12), fixture_id(13), fixture_id(14), fixture_id(15), fixture_id(16), fixture_id(99)
  ], fixture_id(31));
  if sent is distinct from jsonb_build_object(
    fixture_id(11)::text, 'not_eligible', fixture_id(12)::text, 'sent', fixture_id(13)::text, 'not_eligible',
    fixture_id(14)::text, 'not_eligible', fixture_id(15)::text, 'sent', fixture_id(16)::text, 'not_eligible',
    fixture_id(99)::text, 'not_eligible'
  ) then raise exception 'batch must return the actual per-profile results: %', sent; end if;

  begin
    perform send_desk_renewal_alerts('both', array_fill(fixture_id(12), array[21]), fixture_id(32));
    raise exception 'oversized batch silently accepted';
  exception when invalid_parameter_value then null;
  end;
end;
$$;

reset role;
update public.memberships set ends_at = now() + interval '1200 hours' where id = fixture_id(24);
set local role authenticated;
do $$
begin
  if (select outcome from send_desk_renewal_alerts('ending', array[fixture_id(15)], fixture_id(31)))
    is distinct from 'already_sent'
  then raise exception 'replay must acknowledge a recorded notice even after membership changed'; end if;
  if (select outcome from send_desk_renewal_alerts('ending', array[fixture_id(15)], fixture_id(32)))
    is distinct from 'not_eligible'
  then raise exception 'new sends must recheck coverage'; end if;
end;
$$;

reset role;
do $$
begin
  if (select count(*) from notices) <> 2 or (select count(*) from audit_events) <> 2
    or not exists (
      select 1 from notices where for_profile_id = fixture_id(12) and user_id = fixture_id(1)
        and match_profile_id is null and read_at is null and kind = 'renewal_reminder'
        and href = '/app/profiles/' || fixture_id(12)::text
    ) then raise exception 'reminders must be unread, correctly scoped to Alerts, and only audited once'; end if;
  if (select trust_review_note from profiles where id = fixture_id(12)) is distinct from 'Keep this moderation note.'
    or (select trust_review_note from profiles where id = fixture_id(15)) is not null
  then raise exception 'sending a reminder must not create or overwrite a moderation note'; end if;
end;
$$;
rollback;
