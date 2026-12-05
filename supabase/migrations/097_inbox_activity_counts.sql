-- Count the activity a member can actually act on, without fetching message
-- bodies or trusting stale notices as proof of unread messages/pending interests.
create or replace function public.inbox_activity_counts()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with account as (
    select id, active_profile_id
    from public.app_users
    where id = (select auth.uid()) and role = 'member'
  ),
  owned as (
    select p.id
    from public.profiles p join account u on u.id = p.created_by
  ),
  working as (
    select p.id
    from owned p
    where p.id = (select active_profile_id from account) or (select count(*) from owned) = 1
  ),
  blocked as (
    select b.blocked_profile_id as peer
    from public.member_blocks b join working w on w.id = b.blocker_profile_id
    union
    select b.blocker_profile_id as peer
    from public.member_blocks b join working w on w.id = b.blocked_profile_id
  )
  select jsonb_build_object(
    'chatUnread', (
      select count(*)
      from working w
      join public.threads t on t.profile_a = w.id or t.profile_b = w.id
      join public.profiles p on p.id = case when t.profile_a = w.id then t.profile_b else t.profile_a end
      where p.status = 'active' and p.created_by <> (select id from account)
        and not exists (select 1 from blocked b where b.peer = p.id)
        and exists (
          select 1 from public.interests i
          where ((i.from_profile_id = w.id and i.to_profile_id = p.id)
              or (i.from_profile_id = p.id and i.to_profile_id = w.id))
            and (i.status = 'accepted' or (i.status = 'pending' and i.created_at > now() - interval '1200 hours'))
        )
        and exists (
          select 1 from public.messages m
          where m.thread_id = t.id and m.sender_profile_id = p.id
            and m.read_at is null and m.deleted_at is null
        )
    ),
    'likesPending', (
      select count(*)
      from working w join public.interests i on i.to_profile_id = w.id
      join public.profiles p on p.id = i.from_profile_id
      where i.status = 'pending' and i.created_at > now() - interval '1200 hours'
        and p.created_by <> (select id from account)
        and p.status = 'active'
        and not exists (select 1 from blocked b where b.peer = p.id)
    ),
    'alertUnread', (
      select count(*)
      from account u join public.notices n on n.user_id = u.id
      where n.read_at is null and n.kind <> 'chat' and n.created_at >= now() - interval '6 months'
        and (n.for_profile_id is null or n.for_profile_id = (select id from working))
        and (n.match_profile_id is null or exists (
          select 1 from public.profiles p where p.id = n.match_profile_id
            and p.status::text not in ('banned', 'deleted')
            and not exists (select 1 from blocked b where b.peer = p.id)
        ))
    )
  );
$$;

revoke all on function public.inbox_activity_counts() from public, anon, authenticated;
grant execute on function public.inbox_activity_counts() to authenticated;
