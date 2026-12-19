-- Paste into the Supabase SQL editor and run. Read-only. Acts as the "Smart" bride profile (MC-IN-F-41334).
-- Returns one short row per item, so nothing is cut off.
select set_config('request.jwt.claims', '{"sub":"ea0fbda1-df55-437b-a16f-5c42427bfd8c","role":"authenticated"}', true);

with h0 as (select public.discover_tab_home('c34d3e99-3700-4a48-973b-2e8fa2d0f330', array['akkampalle'], 0, 0) as j),
     h1 as (select public.discover_tab_home('c34d3e99-3700-4a48-973b-2e8fa2d0f330', array['akkampalle'], 10, 100) as j)
select 'acting_as' as item, auth.uid()::text as value
union all select 'eligible_profiles', (select count(*)::text from public.discover_eligible('c34d3e99-3700-4a48-973b-2e8fa2d0f330'))
union all select 'counts_only.' || k, v::text from h0, jsonb_each(h0.j -> 'counts') as t(k, v)
union all select 'feed.' || k, v::text from h1, jsonb_each(h1.j -> 'counts') as t(k, v)
union all select 'feed_card_rows', jsonb_array_length(h1.j -> 'rows')::text from h1;
