-- Hide profiles.subject_mobile from member (and anonymous) sessions.
-- The app reads the number only through the server key (service_role).
-- Deploy the matching app code BEFORE running this.
-- Later migrations must not re-grant table-wide SELECT on public.profiles,
-- or this protection is undone (re-run this file to restore it).
-- Rollback: grant select (subject_mobile) on public.profiles to authenticated;

revoke select on public.profiles from authenticated, anon;

do $$
declare
  cols text;
begin
  select string_agg(quote_ident(column_name), ', ' order by ordinal_position)
    into cols
  from information_schema.columns
  where table_schema = 'public'
    and table_name = 'profiles'
    and column_name <> 'subject_mobile';

  execute format('grant select (%s) on public.profiles to authenticated, anon', cols);
end $$;
