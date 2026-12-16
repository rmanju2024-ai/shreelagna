-- Discover honours the viewer's age and marital preferences on every tab (an explicit filter
-- overrides them), adds a Marital filter, and supports sorting custom results.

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
      nullif(btrim(coalesce(p_filters->>'q', '')), '') as find_q,
      nullif(p_filters->>'sort', '') as sort_by,
      coalesce(p_filters, '{}'::jsonb) as filters,
      1000 as max_rows
  ),
  me as (
    select
      case when s.age_min is null and s.age_max is null then m.pref_age_min end as pref_age_min,
      case when s.age_min is null and s.age_max is null then m.pref_age_max end as pref_age_max,
      case when jsonb_typeof(s.filters->'marital') = 'array' and jsonb_array_length(s.filters->'marital') > 0 then null
        else (
          select array_agg(lower(regexp_replace(btrim(v), '[\s-]+', '_', 'g')))
          from unnest(coalesce(nullif(m.pref_maritals, '{}'::text[]),
            case when nullif(btrim(m.pref_marital), '') is not null then array[m.pref_marital] end)) v
        ) end as pref_marital
    from settings s
    left join public.profiles m on m.id = p_mine
  ),
  eligible as not materialized (
    select p.id, p.created_at, p.date_of_birth, p.subject_full_name, a.yrs,
      case when p.status = 'active' then inc.lakh end as income_lakh
    from public.discover_eligible(p_mine) p
    join public.profiles pr on pr.id = p.id
    cross join settings s
    cross join me
    cross join lateral (
      select case when p.date_of_birth <= current_date
        then extract(year from age(current_date, p.date_of_birth))::int end as yrs
    ) a
    cross join lateral (
      select max((n)[1]::numeric) * case when coalesce(p.income_band, '') ~* 'crore|\mcr\M' then 100 else 1 end as lakh
      from regexp_matches(replace(coalesce(p.income_band, ''), ',', ''), '([0-9]+(\.[0-9]+)?)', 'g') n
    ) inc
    where ((p_after_created is null and p_after_id is null)
        or (p.created_at, p.id) < (p_after_created, p_after_id))
      and (s.age_min is null or a.yrs >= s.age_min)
      and (s.age_max is null or a.yrs <= s.age_max)
      and (me.pref_age_min is null or a.yrs >= me.pref_age_min)
      and (me.pref_age_max is null or a.yrs <= me.pref_age_max)
      and (me.pref_marital is null or 'any' = any(me.pref_marital)
        or lower(regexp_replace(btrim(coalesce(pr.marital_status, '')), '[\s-]+', '_', 'g')) = any(me.pref_marital))
      and (jsonb_typeof(s.filters->'marital') is distinct from 'array' or jsonb_array_length(s.filters->'marital') = 0
        or exists (
          select 1 from jsonb_array_elements_text(s.filters->'marital') sel
          where lower(regexp_replace(btrim(sel), '[\s-]+', '_', 'g')) =
            lower(regexp_replace(btrim(coalesce(pr.marital_status, '')), '[\s-]+', '_', 'g'))
        ))
      and (s.find_q is null or (
        case
          when upper(s.find_q) ~ '^(MC-[A-Z]{2}-[FMX]-[0-9]{5,8}|SL[0-9]{6,})$'
            then upper(btrim(coalesce(p.member_code, ''))) = upper(s.find_q)
          else position(lower(s.find_q) in lower(coalesce(p.subject_full_name, ''))) > 0
        end
      ))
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
  bounds as (
    select s.*,
      case when p_exact then least(s.requested, 100) else 1 end as page
    from settings s
  ),
  windowed as (
    select *
    from eligible
    order by
      case when (select sort_by from settings) = 'age_asc' then date_of_birth end desc nulls last,
      case when (select sort_by from settings) = 'age_desc' then date_of_birth end asc nulls last,
      case when (select sort_by from settings) = 'name' then lower(coalesce(subject_full_name, '')) end asc nulls last,
      case when (select sort_by from settings) = 'income' then income_lakh end desc nulls last,
      created_at desc, id desc
    limit (select size + case when p_exact then 1 else 0 end from bounds)
    offset (select (page - 1) * size from bounds)
  ),
  selected as (
    select *, row_number() over () as ord from windowed
    limit (select size from bounds)
  )
  select jsonb_build_object(
    'total', (
      select (page - 1) * size
        + (select count(*)::int from selected)
        + case when p_exact and (select count(*) from windowed) > (select size from bounds) then 1 else 0 end
      from bounds
    ),
    'page', (select page from bounds),
    'rows', coalesce((
      select jsonb_agg(row_json order by s.ord)
      from selected s
      join lateral (
        select
          (select jsonb_object_agg(k, v) from jsonb_each(to_jsonb(p)) t(k, v) where k = any(array[
            'id','created_by','created_at','profile_type','status','is_complete','member_code','subject_full_name','hide_last_seen',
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
              where m.profile_id = p.id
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
