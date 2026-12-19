-- Run AFTER load_test_profiles.sql and migration 129. Run in the Supabase SQL editor (postgres role).
-- Gives the load-test members a realistic mix so every Discover tab has something in it:
--   ~15% joined in the last 30 days            -> New tab
--   ~25% seen in the last 7 days               -> Recently active tab (a few hide last seen)
--   ~20% chose "Any community" (Caste no bar)  -> Caste no bar tab
--   ~40% accept a wider partner age (21-40)    -> viewers outside 24-34 still get Smart picks
-- Only accounts tagged load_test are touched. Re-running re-rolls the mix. load_test_cleanup.sql still removes them.
begin;

with seeded as (
  select p.id, random() as r1, random() as r2, random() as r3, random() as r4
  from public.profiles p
  where p.created_by in (select id from auth.users where raw_user_meta_data ->> 'load_test' = 'true')
)
update public.profiles p
set
  created_at = case when s.r1 < 0.15 then now() - (s.r2 * 29 || ' days')::interval else p.created_at end,
  last_seen_at = case
    when s.r2 < 0.25 then now() - (s.r3 * 6 || ' days')::interval
    else now() - ((8 + s.r3 * 60) || ' days')::interval
  end,
  hide_last_seen = (s.r4 < 0.03),
  pref_community_mode = case
    when s.r3 < 0.20 then '{"pref_communities":["Any community"]}'
    else p.pref_community_mode
  end,
  pref_age_min = case when s.r4 < 0.40 then 21 else p.pref_age_min end,
  pref_age_max = case when s.r4 < 0.40 then 40 else p.pref_age_max end
from seeded s
where p.id = s.id;

commit;

-- Check: how many landed in each bucket.
select
  count(*) filter (where created_at > now() - interval '30 days') as new_30d,
  count(*) filter (where last_seen_at > now() - interval '7 days' and not hide_last_seen) as active_7d,
  count(*) filter (where pref_community_mode like '%Any community%') as caste_no_bar,
  count(*) filter (where pref_age_min = 21 and pref_age_max = 40) as wide_age
from public.profiles
where created_by in (select id from auth.users where raw_user_meta_data ->> 'load_test' = 'true');
