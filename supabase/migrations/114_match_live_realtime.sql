-- Live Discover: stream interest + block changes so peeks refresh without waiting for ChromeSync.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'interests'
  ) then
    alter publication supabase_realtime add table public.interests;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'member_blocks'
  ) then
    alter publication supabase_realtime add table public.member_blocks;
  end if;
end $$;
