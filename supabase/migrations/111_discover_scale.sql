-- Scale Discover for ~100k profiles: filter indexes + bounded exact counts/offsets.

create index if not exists profiles_discover_dob_idx
  on public.profiles (profile_type, date_of_birth)
  where status in ('active', 'pending_review');

create index if not exists profiles_discover_place_idx
  on public.profiles (profile_type, current_state, current_city)
  where status in ('active', 'pending_review');

create index if not exists profiles_discover_community_idx
  on public.profiles (profile_type, community_id, created_at desc, id desc)
  where status in ('active', 'pending_review');

create index if not exists member_blocks_blocker_idx
  on public.member_blocks (blocker_profile_id, blocked_profile_id);

create or replace function public.discover_page(
  p_mine uuid,
  p_filters jsonb default '{}',
  p_page int default 1,
  p_limit int default 10,
  p_after_created timestamptz default null,
  p_after_id uuid default null,
  p_exact boolean default false
)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with settings as (
    select greatest(1, least(coalesce(p_limit, 10), 100)) as size,
      greatest(1, coalesce(p_page, 1)) as requested,
      (p_filters->>'ageMin')::int as age_min,
      (p_filters->>'ageMax')::int as age_max,
      coalesce(p_filters, '{}'::jsonb) as filters,
      -- Cap exact pagination work so deep OFFSET / full-table counts stay bounded at 100k+.
      1000 as max_rows
  ),
  eligible as not materialized (
    select p.id, p.created_at
    from public.discover_eligible(p_mine) p
    cross join settings s
    where ((p_after_created is null and p_after_id is null)
        or (p.created_at, p.id) < (p_after_created, p_after_id))
      and (s.age_min is null or (p.date_of_birth <= current_date and
        extract(year from age(current_date, p.date_of_birth)) >= s.age_min))
      and (s.age_max is null or (p.date_of_birth <= current_date and
        extract(year from age(current_date, p.date_of_birth)) <= s.age_max))
      and (s.filters = '{}'::jsonb or (
        public.discover_facet(s.filters->'kind', p.profile_type::text)
        and public.discover_facet(s.filters->'country', p.current_country)
        and public.discover_facet(s.filters->'state', coalesce(nullif(btrim(p.current_state), ''), p.native_state))
        and public.discover_facet(s.filters->'city', p.current_city)
        and public.discover_facet(
          s.filters->'religion',
          (select religion.name from public.religions religion where religion.id = p.religion_id)
        )
        and public.discover_facet(
          s.filters->'community',
          (select community.name from public.communities community where community.id = p.community_id)
        )
        and public.discover_facet(s.filters->'lifestyle', p.diet)
        and public.discover_facet(s.filters->'education', case when p.status = 'active' then p.qualification end)
        and public.discover_facet(s.filters->'income', case when p.status = 'active' then p.income_band end)
      ))
  ),
  stats as (
    select case when p_exact then (
        select count(*)::int from (select 1 from eligible limit (select max_rows + 1 from settings)) counted
      ) end as raw_total,
      s.*
    from settings s
  ),
  bounds as (
    select stats.*,
      least(coalesce(raw_total, 0), max_rows) as total,
      case when p_exact
        then least(
          requested,
          greatest(1, (least(coalesce(raw_total, 0), max_rows) + size - 1) / size)
        )
        else 1 end as page
    from stats
  ),
  selected as (
    select * from eligible
    order by created_at desc, id desc
    limit (select size from bounds)
    offset (select (page - 1) * size from bounds)
  )
  select jsonb_build_object(
    'total', (select total from bounds),
    'page', (select page from bounds),
    'rows', coalesce((
      select jsonb_agg(row_json order by s.created_at desc, s.id desc)
      from selected s
      join lateral (
        select
          (select jsonb_object_agg(k, v) from jsonb_each(to_jsonb(p)) t(k, v) where k = any(array[
            'id','created_by','created_at','profile_type','status','is_complete','subject_full_name','hide_last_seen',
            'date_of_birth','height_cm','marital_status','diet','mother_tongue','qualification','occupation',
            'employed_in','income_band','current_country','current_state','current_city','native_state',
            'rashi','nakshatra','gana','yoni_animal','yoni','manglik','pref_age_min','pref_age_max',
            'pref_height_min','pref_height_max','pref_maritals','pref_marital','pref_diets','pref_tongues',
            'pref_religions','pref_communities','pref_countries','pref_country','pref_states','pref_state','pref_cities',
            'pref_educations','pref_education','pref_occupations','pref_occupation','pref_employed','pref_incomes',
            'pref_community_mode','is_subscribed','subscription_until'
          ])) || jsonb_build_object(
            'religions', jsonb_build_object('name', r.name),
            'communities', jsonb_build_object('name', c.name),
            'last_seen_at', case when to_jsonb(p)->'hide_last_seen' = 'false'::jsonb then to_jsonb(p)->'last_seen_at' end,
            'has_birth_time', coalesce(btrim(to_jsonb(p)->>'birth_time') ~ '^([01]?[0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9])?$', false),
            'paid', exists (
              select 1 from public.memberships m
              where m.user_id = p.created_by
                and m.status = 'active'
                and (m.ends_at is null or m.ends_at > now())
            )
          ) as row_json
        from public.profiles p
        left join public.religions r on r.id = p.religion_id
        left join public.communities c on c.id = p.community_id
        where p.id = s.id
      ) packed on true
    ), '[]'::jsonb)
  );
$$;

revoke all on function public.discover_page(uuid, jsonb, int, int, timestamptz, uuid, boolean) from public, anon;
grant execute on function public.discover_page(uuid, jsonb, int, int, timestamptz, uuid, boolean) to authenticated;

analyze public.profiles;
analyze public.member_blocks;
analyze public.interests;
