-- Standalone fixture for an empty disposable PostgreSQL database.
-- psql -v ON_ERROR_STOP=1 -f supabase/tests/inbox_activity_counts.sql
begin;
create role anon;
create role authenticated;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$
  select current_setting('fixture.uid', true)::uuid
$$;
create function public.fixture_id(n int) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid
$$;
create table public.app_users (id uuid primary key, role text not null, active_profile_id uuid);
create table public.profiles (id uuid primary key, created_by uuid not null, status text not null);
create table public.threads (id uuid primary key, profile_a uuid not null, profile_b uuid not null);
create table public.messages (thread_id uuid not null, sender_profile_id uuid not null, read_at timestamptz, deleted_at timestamptz);
create table public.interests (from_profile_id uuid not null, to_profile_id uuid not null, status text not null, created_at timestamptz not null);
create table public.member_blocks (blocker_profile_id uuid not null, blocked_profile_id uuid not null);
create table public.notices (user_id uuid not null, kind text not null, created_at timestamptz not null,
  read_at timestamptz, for_profile_id uuid, match_profile_id uuid);

\ir ../migrations/097_inbox_activity_counts.sql
\ir ../migrations/117_inbox_counts_profile.sql

insert into public.app_users values
  (fixture_id(1), 'member', fixture_id(10)),
  (fixture_id(2), 'member', null);
insert into public.profiles (id, created_by, status)
select fixture_id(n), fixture_id(case when n in (10, 11) then 1 else 2 end),
  case when n = 18 then 'banned' when n = 19 then 'pending_review' else 'active' end
from generate_series(10, 19) n;

insert into public.interests values
  (fixture_id(12), fixture_id(10), 'accepted', now()),
  (fixture_id(13), fixture_id(10), 'pending', now()),
  (fixture_id(14), fixture_id(10), 'pending', now() - interval '1200 hours'),
  (fixture_id(15), fixture_id(10), 'pending', now()),
  (fixture_id(16), fixture_id(11), 'pending', now()),
  (fixture_id(17), fixture_id(10), 'declined', now()),
  (fixture_id(18), fixture_id(10), 'pending', now()),
  (fixture_id(19), fixture_id(10), 'pending', now());
insert into public.member_blocks values (fixture_id(15), fixture_id(10));
insert into public.threads (id, profile_a, profile_b)
select fixture_id(n), fixture_id(case when n = 16 then 11 else 10 end), fixture_id(n)
from generate_series(12, 18) n;
insert into public.messages values
  (fixture_id(12), fixture_id(12), null, null),
  (fixture_id(12), fixture_id(12), null, null),
  (fixture_id(13), fixture_id(10), null, null),
  (fixture_id(13), fixture_id(13), now(), null),
  (fixture_id(13), fixture_id(13), null, now()),
  (fixture_id(14), fixture_id(14), null, null),
  (fixture_id(15), fixture_id(15), null, null),
  (fixture_id(16), fixture_id(16), null, null),
  (fixture_id(17), fixture_id(17), null, null),
  (fixture_id(18), fixture_id(18), null, null);
insert into public.notices values
  (fixture_id(1), 'chat', now(), null, fixture_id(10), fixture_id(13)),
  (fixture_id(1), 'interest_received', now(), null, fixture_id(10), fixture_id(14)),
  (fixture_id(1), 'profile_view', now(), null, fixture_id(11), fixture_id(16)),
  (fixture_id(1), 'profile_view', now(), null, fixture_id(10), fixture_id(15)),
  (fixture_id(1), 'profile_view', now(), null, fixture_id(10), fixture_id(18)),
  (fixture_id(1), 'plan', now() - interval '7 months', null, null, null),
  (fixture_id(1), 'plan', now(), now(), null, null);
insert into public.notices
  select fixture_id(1), 'general', now(), null, null, null from generate_series(1, 120);

set role authenticated;
select set_config('fixture.uid', fixture_id(1)::text, true);
do $$
begin
  if public.inbox_activity_counts() <> '{"chatUnread": 1, "likesPending": 1, "alertUnread": 1}' then
    raise exception 'Expected one unread conversation, one actionable interest and one profile alert';
  end if;
end;
$$;

reset role;
update public.messages set read_at = now() where thread_id = fixture_id(12);
update public.app_users set active_profile_id = fixture_id(11) where id = fixture_id(1);
set role authenticated;
do $$
begin
  if public.inbox_activity_counts() <> '{"chatUnread": 1, "likesPending": 1, "alertUnread": 1}' then
    raise exception 'Expected counts for the selected second profile only';
  end if;
end;
$$;

reset role;
update public.app_users set active_profile_id = null where id = fixture_id(1);
set role authenticated;
do $$
begin
  if public.inbox_activity_counts() <> '{"chatUnread": 0, "likesPending": 0, "alertUnread": 0}' then
    raise exception 'Expected no login-wide alerts before a working profile is selected';
  end if;
end;
$$;
select set_config('fixture.uid', fixture_id(2)::text, true);
do $$
begin
  if public.inbox_activity_counts() <> '{"chatUnread": 0, "likesPending": 0, "alertUnread": 0}' then
    raise exception 'Expected no data from the first account';
  end if;
end;
$$;
rollback;
