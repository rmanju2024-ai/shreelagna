-- Supabase linter fixes: pin search_path, close trigger-only RPCs, stop bucket listing.
begin;

alter function public.touch_updated_at() set search_path = public, pg_temp;
alter function public.enforce_photo_cap() set search_path = public, pg_temp;
alter function public.enforce_profile_cap() set search_path = public, pg_temp;
alter function public.block_open_interest_pair() set search_path = public, pg_temp;
alter function public.recompute_profile_complete(uuid) set search_path = public, pg_temp;
alter function public.profile_can_initiate(uuid) set search_path = public, pg_temp;
alter function public.interest_accepted(uuid, uuid) set search_path = public, pg_temp;
alter function public.discover_eligible(uuid, uuid[]) set search_path = public, pg_temp;
alter function public.desk_renewal_candidates(text, timestamptz, uuid[]) set search_path = public, pg_temp;

-- Trigger-only functions: firing a trigger does not need EXECUTE, so they need not be RPC-callable.
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.assign_member_code() from public, anon, authenticated;
revoke all on function public.archive_interests_for_profile() from public, anon, authenticated;

-- Public object URLs do not need a SELECT policy; keep owner-only access so uploads/removes still work.
drop policy if exists profile_media_public_read on storage.objects;
drop policy if exists profile_media_owner_read on storage.objects;
create policy profile_media_owner_read
  on storage.objects for select to authenticated
  using (
    bucket_id = 'profile-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

commit;
