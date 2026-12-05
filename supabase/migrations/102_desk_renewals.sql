begin;

create index memberships_legacy_renewal_idx
  on public.memberships (user_id, ends_at desc, id)
  where profile_id is null and status = 'active' and ends_at is not null;

-- A staff operation may be retried after a lost response. Keep its identity
-- with the notice, without conflating it with a profile-review comment.
alter table public.notices add column renewal_request_id uuid;
create unique index notices_renewal_request_idx
  on public.notices (for_profile_id, renewal_request_id)
  where renewal_request_id is not null;

-- Shared by reads and writes. Match Desk's resolveMembership inputs: active,
-- dated coverage for this profile first, then legacy account-wide coverage.
-- An expired paid row does not eclipse a still-live welcome gift.
create function public.desk_renewal_candidates(p_show text, p_now timestamptz, p_profile_ids uuid[])
returns table (profile_id uuid, user_id uuid, ends_at timestamptz, coverage_kind text, plan_code text)
language sql
stable
as $$
  with coverage as (
    select p.id as profile_id, u.id as user_id, coalesce(paid.plan_code, legacy.plan_code) as plan_code,
      date_trunc('milliseconds', coalesce(paid.ends_at, legacy.ends_at)) as paid_until,
      date_trunc('milliseconds', p.created_at)
        + interval '24 hours' * (case when u.welcome_days > 0 then u.welcome_days else 61 end) as welcome_until
    from (
      -- Keep the bounded send path indexable even with a generic query plan.
      select f.id, f.created_by, f.created_at from public.profiles f where p_profile_ids is null
      union all
      select f.id, f.created_by, f.created_at from public.profiles f where f.id = any(p_profile_ids)
    ) p
    join public.app_users u on u.id = p.created_by
    left join public.memberships paid
      on paid.profile_id = p.id and paid.status = 'active' and paid.ends_at is not null
    left join lateral (
      select m.ends_at, m.plan_code
      from public.memberships m
      where paid.id is null and m.profile_id is null and m.user_id = u.id
        and m.status = 'active' and m.ends_at is not null
      order by m.ends_at desc, m.id
      limit 1
    ) legacy on true
    where u.role not in ('admin', 'service')
  ),
  resolved as (
    select c.profile_id, c.user_id, c.plan_code,
      case
        when isfinite(c.paid_until) and c.paid_until > p_now then c.paid_until
        when isfinite(c.welcome_until) and c.welcome_until > p_now then c.welcome_until
        when isfinite(c.paid_until) then c.paid_until
        when isfinite(c.welcome_until) then c.welcome_until
      end as ends_at,
      case
        when isfinite(c.paid_until) and c.paid_until > p_now then 'paid'
        when isfinite(c.welcome_until) and c.welcome_until > p_now then 'welcome'
        else 'lapsed'
      end as coverage_kind
    from coverage c
  )
  select r.profile_id, r.user_id, r.ends_at, r.coverage_kind,
    case when r.coverage_kind = 'paid' then r.plan_code end
  from resolved r
  where (p_show in ('both', 'ending') and r.ends_at > p_now and r.ends_at <= p_now + interval '168 hours')
    or (p_show in ('both', 'expired') and r.ends_at <= p_now)
$$;

create function public.list_desk_renewals(p_show text, p_page integer)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  page_size constant integer := 20; -- DESK_PAGE_SIZE
  as_of timestamptz := date_trunc('milliseconds', statement_timestamp());
  result jsonb;
begin
  if not public.is_staff() then raise insufficient_privilege; end if;
  if p_show is null or p_show not in ('both', 'ending', 'expired') then
    raise exception 'Invalid renewal filter' using errcode = '22023';
  end if;

  with eligible as materialized (
    select * from public.desk_renewal_candidates(p_show, as_of, null)
  ),
  tally as (
    select count(*) as total,
      least(greatest(1, p_page), greatest(1, (count(*) + page_size - 1) / page_size)) as page
    from eligible
  ),
  picked as (
    select * from eligible
    order by ends_at, profile_id
    limit page_size offset (select (page - 1) * page_size from tally)
  )
  select jsonb_build_object('total', tally.total, 'page', tally.page, 'asOf', as_of, 'rows', (
    select coalesce(jsonb_agg(jsonb_build_object(
      'profileId', pick.profile_id, 'endsAt', pick.ends_at, 'kind', pick.coverage_kind, 'planCode', pick.plan_code,
      'planName', mp.name, 'memberCode', p.member_code, 'subjectName', p.subject_full_name,
      'mobile', p.subject_mobile, 'displayName', u.display_name, 'email', u.email
    ) order by pick.ends_at, pick.profile_id), '[]'::jsonb)
    from picked pick
    join public.profiles p on p.id = pick.profile_id
    join public.app_users u on u.id = pick.user_id
    left join public.member_plans mp on mp.code = pick.plan_code
  )) into result from tally;

  return result;
end;
$$;

create function public.send_desk_renewal_alerts(p_show text, p_profile_ids uuid[], p_request_id uuid)
returns table (profile_id uuid, outcome text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  as_of timestamptz := date_trunc('milliseconds', statement_timestamp());
begin
  if not public.is_staff() then raise insufficient_privilege; end if;
  if p_show is null or p_show not in ('both', 'ending', 'expired') or p_request_id is null
    or p_profile_ids is null or cardinality(p_profile_ids) not between 1 and 20
    or array_ndims(p_profile_ids) is distinct from 1 or array_position(p_profile_ids, null) is not null then
    raise exception 'Invalid renewal alert batch' using errcode = '22023';
  end if;

  return query
  with requested as (
    select distinct r.id from unnest(p_profile_ids) r(id)
  ),
  prior as (
    select n.for_profile_id from public.notices n
    where n.renewal_request_id = p_request_id and n.for_profile_id = any(p_profile_ids)
  ),
  eligible as (
    select c.profile_id, c.user_id
    from public.desk_renewal_candidates(p_show, as_of, p_profile_ids) c
    where not exists (select 1 from prior where prior.for_profile_id = c.profile_id)
  ),
  sent as (
    insert into public.notices (user_id, kind, title, body, href, for_profile_id, renewal_request_id)
    select e.user_id, 'renewal_reminder', 'Renewal reminder',
      'Please renew your plan as soon as possible so you can stay in touch with interested profiles.',
      '/app/profiles/' || e.profile_id::text, e.profile_id, p_request_id
    from eligible e
    order by e.profile_id
    on conflict (for_profile_id, renewal_request_id) where renewal_request_id is not null do nothing
    returning for_profile_id
  ),
  audit as (
    insert into public.audit_events (actor_user_id, actor_role, action, entity_type, entity_id)
    select auth.uid(), u.role, 'membership.renewal_alert', 'profile', s.for_profile_id::text
    from sent s join public.app_users u on u.id = auth.uid()
  )
  select r.id, case
    when s.for_profile_id is not null then 'sent'
    -- If an eligible insert lost a concurrent conflict, the same request
    -- already exists, even if it wasn't visible in this statement's snapshot.
    when p.for_profile_id is not null or e.profile_id is not null then 'already_sent'
    else 'not_eligible'
  end
  from requested r
  left join sent s on s.for_profile_id = r.id
  left join prior p on p.for_profile_id = r.id
  left join eligible e on e.profile_id = r.id;
end;
$$;

revoke all on function public.desk_renewal_candidates(text, timestamptz, uuid[]) from public, anon, authenticated;
revoke all on function public.list_desk_renewals(text, integer) from public, anon, authenticated;
revoke all on function public.send_desk_renewal_alerts(text, uuid[], uuid) from public, anon, authenticated;
grant execute on function public.list_desk_renewals(text, integer) to authenticated;
grant execute on function public.send_desk_renewal_alerts(text, uuid[], uuid) to authenticated;

commit;
