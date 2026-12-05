begin;

create index if not exists desk_profiles_status_created_idx on public.profiles (status, created_at, id);
create index if not exists desk_verification_status_created_idx on public.profile_verification_cases (status, created_at, id);
create index if not exists desk_safety_status_created_idx on public.safety_reports (status, created_at, id);
create index if not exists desk_staff_audit_at_idx on public.audit_events (at desc, id desc)
  where actor_role in ('service', 'admin') and entity_type <> 'ticket';

-- One paged row per person who started but does not have a finished profile.
create or replace function public.desk_started_queue()
returns table (
  id uuid, email text, display_name text, last_seen_at timestamptz, last_login_at timestamptz,
  created_at timestamptz, activity_at timestamptz, draft_id uuid, member_code text, profile_type text
)
language sql stable set search_path = ''
as $$
  select u.id, u.email, u.display_name, u.last_seen_at, u.last_login_at, u.created_at,
         coalesce(u.last_seen_at, u.last_login_at, u.created_at), draft.id, draft.member_code, draft.profile_type::text
  from public.app_users u
  left join lateral (
    select p.id, p.member_code, p.profile_type from public.profiles p
    where p.created_by = u.id and (p.status = 'draft' or p.status is null)
    order by p.updated_at desc nulls last, p.id
    limit 1
  ) draft on true
  where (u.role is null or u.role = 'member')
    and not exists (
      select 1 from public.profiles p where p.created_by = u.id
        and (p.status in ('active', 'pending_review') or p.is_complete is true)
    )
    and (draft.id is not null or not exists (select 1 from public.profiles p where p.created_by = u.id));
$$;

-- Keep this data cached independently of work claims and other queue mutations.
-- Compute the count buckets in SQL without dozens of concurrent HTTP requests.
create or replace function public.desk_overview_counts(p_now timestamptz, p_welcome_days integer)
returns jsonb
language sql stable set search_path = ''
as $$
  with calendar as (
    select date_trunc('month', p_now at time zone 'Asia/Kolkata') as month_start,
           date_trunc('day', p_now at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata' as day_start
  ), profile_counts as (
    select count(*) as profiles,
      count(*) filter (where profile_type = 'vadhu') as vadhu, count(*) filter (where profile_type = 'vara') as vara,
      count(*) filter (where status = 'active') as active, count(*) filter (where status = 'hidden') as hidden,
      count(*) filter (where status = 'on_hold') as hold, count(*) filter (where status = 'draft') as draft,
      count(*) filter (where status = 'pending_review') as review,
      count(*) filter (where created_at >= (select day_start from calendar)) as today,
      count(*) filter (where created_at >= p_now - interval '7 days') as week,
      count(*) filter (where created_at >= p_now - interval '30 days') as month
    from public.profiles
  ), member_counts as (
    select count(*) as members, count(*) filter (where last_seen_at is not null) as seen,
      count(*) filter (where welcome_started_at >= p_now - make_interval(days => p_welcome_days)) as welcome
    from public.app_users where role = 'member'
  ), ticket_counts as (
    select count(*) filter (where status = 'new' or status is null) as new,
      count(*) filter (where status = 'in_progress') as busy,
      count(*) filter (where status = 'on_hold') as hold,
      count(*) filter (where status = 'done') as done
    from public.tickets
  ), interest_counts as (
    select count(*) filter (where status = 'pending') as pending,
      count(*) filter (where status = 'accepted') as accepted from public.interests
  ), profile_months as (
    select to_char(created_at at time zone 'Asia/Kolkata', 'YYYY-MM') as month, count(*) as total
    from public.profiles where created_at >= ((select month_start from calendar) - interval '11 months') at time zone 'Asia/Kolkata'
    group by 1
  ), plan_months as (
    select to_char(created_at at time zone 'Asia/Kolkata', 'YYYY-MM') as month, count(*) as total
    from public.memberships where status in ('active', 'cancelled')
      and created_at >= ((select month_start from calendar) - interval '11 months') at time zone 'Asia/Kolkata'
    group by 1
  ), live_plans as (
    select plan_code, count(*) as total from public.memberships
    where status = 'active' and ends_at > p_now group by plan_code
  )
  select jsonb_build_object(
    'profiles', (select to_jsonb(p) from profile_counts p),
    'members', (select to_jsonb(m) from member_counts m),
    'tickets', (select to_jsonb(t) from ticket_counts t),
    'interests', (select to_jsonb(i) from interest_counts i),
    'viewsWeek', (select count(*) from public.profile_views where viewed_at >= p_now - interval '7 days'),
    'profileMonths', coalesce((select jsonb_object_agg(month, total) from profile_months), '{}'::jsonb),
    'planMonths', coalesce((select jsonb_object_agg(month, total) from plan_months), '{}'::jsonb),
    'livePlans', coalesce((select jsonb_object_agg(plan_code, total) from live_plans), '{}'::jsonb)
  );
$$;

revoke all on function public.desk_started_queue() from public, anon, authenticated;
grant execute on function public.desk_started_queue() to service_role;
revoke all on function public.desk_overview_counts(timestamptz, integer) from public, anon, authenticated;
grant execute on function public.desk_overview_counts(timestamptz, integer) to service_role;

commit;
