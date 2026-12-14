-- Members may delete their own listing (service role still used when present).
grant delete on public.profiles to authenticated;

drop policy if exists profiles_delete_own on public.profiles;
create policy profiles_delete_own on public.profiles
  for delete
  using (created_by = auth.uid());
