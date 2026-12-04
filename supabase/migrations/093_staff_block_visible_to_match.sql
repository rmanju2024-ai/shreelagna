-- Members must still be able to read a staff block so Discover can leave
-- that profile out. They still cannot insert or delete a staff block.

drop policy if exists member_blocks_owner_select on public.member_blocks;
create policy member_blocks_owner_select on public.member_blocks
  for select using (
    public.owns_profile(blocker_profile_id)
    or public.owns_profile(blocked_profile_id)
  );
