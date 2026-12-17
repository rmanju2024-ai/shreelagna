-- Stop members reading storage paths of photos that the owner keeps hidden until an interest is accepted.
-- Owner, staff, and profiles with hide_photo_until_accept = false behave as before.
drop policy if exists media_select on public.media;
create policy media_select on public.media
  for select using (
    public.can_view_profile(profile_id)
    and (
      public.owns_profile(profile_id)
      or public.is_staff()
      or (
        status = 'approved'
        and (
          exists (
            select 1 from public.profiles t
            where t.id = media.profile_id and t.hide_photo_until_accept is false
          )
          or exists (
            select 1 from public.profiles v
            where v.created_by = (select auth.uid())
              and public.interest_accepted(v.id, media.profile_id)
          )
        )
      )
    )
  );
