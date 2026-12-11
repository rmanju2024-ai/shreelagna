-- Recipients must be able to stamp read_at on incoming messages.
-- messages_update_own only allows editing your own sent rows, so Inbox
-- unread stayed stuck after opening chat from a profile peek.
drop policy if exists messages_mark_read on public.messages;
create policy messages_mark_read on public.messages
  for update
  using (
    not public.owns_profile(sender_profile_id)
    and exists (
      select 1
      from public.threads t
      where t.id = thread_id
        and (public.owns_profile(t.profile_a) or public.owns_profile(t.profile_b))
    )
  )
  with check (
    not public.owns_profile(sender_profile_id)
    and exists (
      select 1
      from public.threads t
      where t.id = thread_id
        and (public.owns_profile(t.profile_a) or public.owns_profile(t.profile_b))
    )
  );
