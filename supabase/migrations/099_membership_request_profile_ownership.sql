-- Member requests follow the profile that owns the membership. Keep the
-- independent staff policy and existing membership history unchanged.
begin;

alter policy memberships_insert_own on public.memberships
  with check (
    user_id = auth.uid()
    and source = 'request'
    and status = 'pending'
    and public.owns_profile(profile_id)
  );

alter policy memberships_update_own_pending on public.memberships
  using (
    user_id = auth.uid()
    and source = 'request'
    and status = 'pending'
    and public.owns_profile(profile_id)
  )
  with check (
    user_id = auth.uid()
    and source = 'request'
    and status = 'pending'
    and public.owns_profile(profile_id)
  );

commit;
