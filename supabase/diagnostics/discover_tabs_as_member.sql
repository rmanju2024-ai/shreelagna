-- Paste into the Supabase SQL editor and run. Read-only.
-- Same as the app: the "authenticated" role, with that role's own time limit. If the app is timing out, this shows it.
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"ea0fbda1-df55-437b-a16f-5c42427bfd8c","role":"authenticated"}', true);
select current_setting('statement_timeout') as item, current_user::text as value
union all
select 'smart', (public.discover_tab_home('c34d3e99-3700-4a48-973b-2e8fa2d0f330', array['akkampalle'], 10, 100) -> 'counts' ->> 'smart');
