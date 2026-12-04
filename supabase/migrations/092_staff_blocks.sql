-- Staff safety blocks stay in member_blocks so both families stay apart,
-- and members cannot see or lift them from Blocked profiles.

alter table public.member_blocks
  add column if not exists by_staff boolean not null default false;

drop policy if exists member_blocks_owner on public.member_blocks;
drop policy if exists member_blocks_owner_select on public.member_blocks;
drop policy if exists member_blocks_owner_insert on public.member_blocks;
drop policy if exists member_blocks_owner_delete on public.member_blocks;

create policy member_blocks_owner_select on public.member_blocks
  for select using (
    public.owns_profile(blocker_profile_id)
    or public.owns_profile(blocked_profile_id)
  );

create policy member_blocks_owner_insert on public.member_blocks
  for insert with check (public.owns_profile(blocker_profile_id) and by_staff = false);

create policy member_blocks_owner_delete on public.member_blocks
  for delete using (public.owns_profile(blocker_profile_id) and by_staff = false);
