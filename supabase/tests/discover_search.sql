-- Standalone regression fixture for an EMPTY disposable PostgreSQL database only.
-- psql -v ON_ERROR_STOP=1 -f supabase/tests/discover_search.sql
-- No application data is needed. Intentionally omit the optional pref_tongues column.
begin;
create role anon;
create role authenticated;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$
  select current_setting('fixture.uid', true)::uuid
$$;

create type public.profile_type as enum ('vadhu', 'vara');
create type public.profile_status as enum ('active', 'pending_review', 'draft', 'hidden', 'on_hold');
create table public.app_users (id uuid primary key, role text not null, active_profile_id uuid);
create table public.communities (id uuid primary key, name text);
create table public.religions (id uuid primary key, name text);
create table public.profiles (
  id uuid primary key, created_by uuid not null, profile_type public.profile_type not null,
  status public.profile_status not null, created_at timestamptz not null, date_of_birth date,
  religion_id uuid, community_id uuid, current_country text, current_state text, native_state text,
  current_city text, diet text, qualification text, income_band text, hide_photo_until_accept boolean,
  hide_from_communities text[] default '{}', hide_from_cities text[] default '{}', birth_time time,
  pref_community_mode text, subject_full_name text, member_code text
);
create table public.member_blocks (blocker_profile_id uuid, blocked_profile_id uuid);
create table public.interests (from_profile_id uuid, to_profile_id uuid, status text, created_at timestamptz);
create table public.memberships (user_id uuid, status text, ends_at timestamptz);
create table public.media (
  id uuid primary key default gen_random_uuid(), profile_id uuid, kind text, status text,
  storage_path text, is_primary boolean, created_at timestamptz default now()
);

\ir ../migrations/096_discover_search.sql
\ir ../migrations/109_discover_speed.sql
\ir ../migrations/111_discover_scale.sql
\ir ../migrations/113_discover_find.sql

create function public.fixture_id(n int) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid
$$;
insert into public.app_users
select public.fixture_id(n), case when n = 125 then 'admin' else 'member' end, null
from generate_series(1, 125) n;
insert into public.profiles
  (id, created_by, profile_type, status, created_at, date_of_birth, current_country, native_state,
   current_city, diet, qualification, income_band, hide_photo_until_accept, birth_time, pref_community_mode)
select public.fixture_id(n), public.fixture_id(n),
  case when n = 1 then 'vara' else 'vadhu' end::public.profile_type,
  case when n = 124 then 'pending_review' else 'active' end::public.profile_status,
  case when n >= 3 then '2020-01-02' else '2020-01-01' end::timestamptz,
  (current_date - interval '30 years')::date, 'India', 'Karnataka',
  case when n in (2, 3, 4, 5, 6, 124, 125) then ' Mysuru ' else 'Chennai' end,
  'Vegetarian', 'Graduate', '10 lakh',
  case when n = 8 then null else n <> 2 and n <> 124 end, '06:30', '{"pref_tongues":["Kannada"]}'
from generate_series(1, 125) n;
insert into public.member_blocks values (public.fixture_id(3), public.fixture_id(1));
update public.profiles set subject_full_name = 'Mysuru Match', member_code = 'MC-KA-F-00002' where id = public.fixture_id(2);
update public.profiles set subject_full_name = 'Blocked Bride', member_code = 'MC-KA-F-00003' where id = public.fixture_id(3);
update public.profiles set hide_from_cities = array['CHENNAI'] where id = public.fixture_id(4);
update public.profiles set hide_from_cities = null where id = public.fixture_id(6);
insert into public.interests values
  (public.fixture_id(5), public.fixture_id(1), 'pending', now() - interval '51 days'),
  (public.fixture_id(7), public.fixture_id(1), 'pending', now()),
  (public.fixture_id(8), public.fixture_id(1), 'accepted', now()),
  (public.fixture_id(1), public.fixture_id(9), 'accepted', now());
insert into public.media (profile_id, kind, status, storage_path, is_primary) values
  (public.fixture_id(2), 'photo', 'pending', 'fixture-review.jpg', true),
  (public.fixture_id(2), 'photo', 'approved', 'fixture-open.jpg', false),
  (public.fixture_id(7), 'photo', 'approved', 'fixture-pending-interest.jpg', true),
  (public.fixture_id(8), 'photo', 'approved', 'fixture-unknown-flag.jpg', true),
  (public.fixture_id(9), 'photo', 'approved', 'fixture-accepted.jpg', true),
  (public.fixture_id(9), 'photo', 'rejected', 'fixture-rejected.jpg', false),
  (public.fixture_id(3), 'photo', 'approved', 'fixture-blocked.jpg', true),
  (public.fixture_id(124), 'photo', 'approved', 'fixture-profile-in-review.jpg', true);

set role authenticated;
select set_config('fixture.uid', '00000000-0000-0000-0000-000000000001', true);

do $$
declare
  mine uuid := public.fixture_id(1);
  filtered jsonb;
  batch jsonb;
  next_batch jsonb;
  media jsonb;
begin
  filtered := public.discover_page(mine,
    '{"city":["mysuru"],"state":["KARNATAKA"],"kind":["vadhu"],"ageMin":30,"ageMax":30,"education":["Graduate"]}',
    10, 10, null, null, true);
  if filtered->>'total' is distinct from '1' or filtered->>'page' is distinct from '1'
    or filtered->'rows'->0->>'id' is distinct from public.fixture_id(2)::text then
    raise exception 'Expected the older eligible filtered match and correct clamped total';
  end if;
  if filtered->'rows'->0 ? 'birth_time' or filtered->'rows'->0->>'has_birth_time' is distinct from 'true'
    or filtered->'rows'->0->>'pref_community_mode' is null then
    raise exception 'Expected a chart readiness boolean and backwards-compatible preferences';
  end if;

  filtered := public.discover_page(mine, '{"q":"Mysuru Match"}', 1, 10, null, null, true);
  if filtered->>'total' is distinct from '1'
    or filtered->'rows'->0->>'id' is distinct from public.fixture_id(2)::text
    or filtered->'rows'->0->>'member_code' is distinct from 'MC-KA-F-00002' then
    raise exception 'Expected name find to stay inside Discover eligibility';
  end if;
  filtered := public.discover_page(mine, '{"q":"MC-KA-F-00002"}', 1, 10, null, null, true);
  if filtered->>'total' is distinct from '1'
    or filtered->'rows'->0->>'id' is distinct from public.fixture_id(2)::text then
    raise exception 'Expected Profile ID find to return the eligible match';
  end if;
  filtered := public.discover_page(mine, '{"q":"Blocked Bride"}', 1, 10, null, null, true);
  if filtered->>'total' is distinct from '0' or jsonb_array_length(filtered->'rows') <> 0 then
    raise exception 'Expected blocked profiles to stay hidden from name find';
  end if;

  batch := public.discover_page(mine, '{}', 1, 100)->'rows';
  next_batch := public.discover_page(mine, '{}', 1, 100,
    (batch->99->>'created_at')::timestamptz, (batch->99->>'id')::uuid)->'rows';
  if jsonb_array_length(batch) is distinct from 100 or jsonb_array_length(next_batch) <> 19
    or next_batch->-1->>'id' is distinct from public.fixture_id(2)::text
    or exists (select 1 from jsonb_array_elements(batch) a join jsonb_array_elements(next_batch) b
      on a->>'id' = b->>'id') then
    raise exception 'Expected disjoint keyset pages, even with tied timestamps';
  end if;

  media := public.discover_photos(mine, array[
    public.fixture_id(2), public.fixture_id(3), public.fixture_id(7), public.fixture_id(8), public.fixture_id(9), public.fixture_id(124)
  ]);
  if (select count(*) from jsonb_array_elements(media) m) <> 4
    or (select m->'paths' from jsonb_array_elements(media) m where m->>'id' = public.fixture_id(2)::text)
      is distinct from '["fixture-open.jpg"]'::jsonb
    or (select m->'paths' from jsonb_array_elements(media) m where m->>'id' = public.fixture_id(7)::text)
      is distinct from '[]'::jsonb
    or (select m->'paths' from jsonb_array_elements(media) m where m->>'id' = public.fixture_id(8)::text)
      is distinct from '[]'::jsonb
    or (select m->'paths' from jsonb_array_elements(media) m where m->>'id' = public.fixture_id(9)::text)
      is distinct from '["fixture-accepted.jpg"]'::jsonb then
    raise exception 'Expected approved photos only, with acceptance and privacy flags checked';
  end if;
  if exists (select 1 from jsonb_array_elements(public.browse_bundle(mine)->'rows') r where r ? 'photo_path') then
    raise exception 'Expected the compatibility RPC to omit media paths';
  end if;
end;
$$;
rollback;
