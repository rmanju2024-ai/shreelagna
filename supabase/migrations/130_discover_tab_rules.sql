-- Discover tab rules, revised.
--
-- Tab order: Smart picks, New, Nearby, Same community, Recently active, Caste no bar, All profiles.
--
-- The common four apply to every tab except All profiles (Caste no bar skips only the community rule):
--   1. Community: one of the communities YOU chose (empty or "Any community" means every community)
--   2. Age: allowed by both profiles' stated choices
--   3. Marital status: allowed by both profiles' stated choices
--   4. Mother tongue: one of the languages you chose (empty or "Any language" means every language)
-- On top of those, each tab adds only its own rule, never one of the four:
--   Smart picks      height + religion allowed by both, then ranked by your other stated choices
--                    (diet, education, work, income, country, state, city, ...)
--   New              joined in the last 30 days
--   Nearby           lives within 100 km
--   Same community   the same community as your own profile, ranked by your other stated choices
--   Recently active  seen in the last 7 days (not when they hide last seen)
--   Caste no bar     explicitly chose "Any community"; age, marital status and mother tongue only
--   All profiles     everyone eligible, no rules
-- An empty or "any" choice never restricts. An unknown height never hides anyone.

begin;

drop function if exists public.discover_tab_ranked(uuid, text[], text);
drop function if exists public.discover_pool(uuid, text[]);

-- Every eligible profile for p_mine with its tab flags. Internal: callers use the functions further down.
create or replace function public.discover_pool(p_mine uuid, p_near text[] default '{}')
returns table (
  id uuid,
  created_at timestamptz,
  gate boolean,
  gate_open boolean,
  extras boolean,
  is_new boolean,
  is_near boolean,
  near_rank int,
  is_comm boolean,
  is_open boolean,
  is_active boolean,
  last_seen timestamptz,
  tier int,
  paid boolean,
  complete boolean,
  pct int,
  smart_in boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  with me as materialized (
    select
      m.community_id as m_community,
      public.dm_norm(m.mother_tongue) as m_tn,
      m.height_cm as m_height,
      case when m.date_of_birth <= current_date then extract(year from age(current_date, m.date_of_birth))::int end as m_yrs,
      public.dm_mkey(m.marital_status) as m_mk,
      public.dm_norm(rel.name) as m_rel,
      m.pref_age_min as m_age_min, m.pref_age_max as m_age_max,
      m.pref_height_min as m_height_min, m.pref_height_max as m_height_max,
      f.l_marital, f.l_religion, f.l_tongue,
      public.dm_open(f.l_marital, 'any') as o_marital,
      public.dm_open(f.l_religion, 'Any religion') as o_religion,
      public.dm_open(f.l_tongue, 'Any language') as o_tongue,
      public.dm_open(f.l_diet, 'Any diet') as o_diet,
      public.dm_open(f.l_community, 'Any community') as o_community,
      public.dm_open(f.l_country, 'Any country') as o_country,
      public.dm_open(f.l_state, 'Any state') as o_state,
      public.dm_open(f.l_city, 'Any city') as o_city,
      public.dm_open(f.l_edu, 'Any education') as o_edu,
      public.dm_open(f.l_occ, 'Any occupation') as o_occ,
      public.dm_open(f.l_emp, 'Any workplace') as o_emp,
      public.dm_open(f.l_inc, 'Any income') as o_inc,
      public.dm_expand(f.l_religion) as x_religion, public.dm_expand(f.l_tongue) as x_tongue,
      public.dm_expand(f.l_diet) as x_diet, public.dm_expand(f.l_community) as x_community,
      public.dm_expand(f.l_country) as x_country, public.dm_expand(f.l_state) as x_state,
      public.dm_expand(f.l_city) as x_city, public.dm_expand(f.l_edu) as x_edu,
      public.dm_expand(f.l_occ) as x_occ, public.dm_expand(f.l_emp) as x_emp, public.dm_expand(f.l_inc) as x_inc,
      (select coalesce(array_agg(public.dm_norm(x)), '{}'::text[]) from unnest(coalesce(p_near, '{}')) x) as m_near
    from public.profiles m
    left join public.religions rel on rel.id = m.religion_id
    cross join lateral (
      select
        array(select public.dm_mkey(x) from unnest(public.dm_list(to_jsonb(m), 'pref_maritals', 'pref_marital')) x) as l_marital,
        public.dm_list(to_jsonb(m), 'pref_religions') as l_religion,
        public.dm_list(to_jsonb(m), 'pref_tongues') as l_tongue,
        public.dm_list(to_jsonb(m), 'pref_diets') as l_diet,
        public.dm_list(to_jsonb(m), 'pref_communities') as l_community,
        public.dm_list(to_jsonb(m), 'pref_countries', 'pref_country') as l_country,
        public.dm_list(to_jsonb(m), 'pref_states', 'pref_state') as l_state,
        public.dm_list(to_jsonb(m), 'pref_cities') as l_city,
        public.dm_list(to_jsonb(m), 'pref_educations', 'pref_education') as l_edu,
        public.dm_list(to_jsonb(m), 'pref_occupations', 'pref_occupation') as l_occ,
        public.dm_list(to_jsonb(m), 'pref_employed') as l_emp,
        public.dm_list(to_jsonb(m), 'pref_incomes') as l_inc
    ) f
    where m.id = p_mine
  ),
  stated as materialized (
    -- How many facets (outside the common four) the viewer restricted: the denominator of the Smart score.
    select me.*,
      (case when m_height_min is not null and m_height_max is not null and m_height_min <= m_height_max then 1 else 0 end)
      + (case when o_religion then 0 else 1 end) + (case when o_diet then 0 else 1 end)
      + (case when o_country then 0 else 1 end) + (case when o_state then 0 else 1 end)
      + (case when o_city then 0 else 1 end) + (case when o_edu then 0 else 1 end)
      + (case when o_occ then 0 else 1 end) + (case when o_emp then 0 else 1 end)
      + (case when o_inc then 0 else 1 end) as m_total
    from me
  ),
  cand as materialized (
    select
      e.id, e.created_at, e.community_id, e.current_city, e.current_state, e.current_country,
      e.diet, e.qualification, e.income_band,
      pr.marital_status, pr.height_cm, pr.mother_tongue, pr.occupation, pr.employed_in,
      pr.is_complete, pr.last_seen_at, pr.hide_last_seen,
      pr.pref_age_min as t_age_min, pr.pref_age_max as t_age_max,
      pr.pref_height_min as t_height_min, pr.pref_height_max as t_height_max,
      case when e.date_of_birth <= current_date then extract(year from age(current_date, e.date_of_birth))::int end as yrs,
      x.j,
      array(select public.dm_mkey(l) from unnest(public.dm_list(x.j, 'pref_maritals', 'pref_marital')) l) as t_marital,
      public.dm_list(x.j, 'pref_religions') as t_religion,
      public.dm_list(x.j, 'pref_tongues') as t_tongue,
      rel.name as religion_name, com.name as community_name
    from public.discover_eligible(p_mine) e
    join public.profiles pr on pr.id = e.id
    cross join lateral (select to_jsonb(pr) as j) x
    left join public.religions rel on rel.id = e.religion_id
    left join public.communities com on com.id = e.community_id
  ),
  gated as materialized (
    select c.*, s.*,
      -- The common four, for every tab but All profiles:
      --   age and marital status: allowed by both profiles' stated choices; mother tongue: yours;
      --   community: one of the communities you chose (nothing chosen, or "Any community": everyone).
      -- gate_open is the same without the community rule, for people who chose "Any community".
      (
        (s.m_age_min is null or s.m_age_max is null or s.m_age_min > s.m_age_max
          or coalesce(c.yrs between s.m_age_min and s.m_age_max, false))
        and (c.t_age_min is null or c.t_age_max is null or c.t_age_min > c.t_age_max
          or s.m_yrs is null or s.m_yrs between c.t_age_min and c.t_age_max)
        and (s.o_marital or public.dm_mkey(c.marital_status) = any(s.l_marital))
        and (s.m_mk = '' or cardinality(c.t_marital) = 0 or 'any' = any(c.t_marital) or s.m_mk = any(c.t_marital))
        and (s.o_tongue or public.dm_norm(c.mother_tongue) = any(s.x_tongue))
      ) as gate_open,
      (s.o_community or public.dm_norm(c.community_name) = any(s.x_community)) as comm_ok,
      -- Extra rules the Smart picks tab adds (not part of the common four):
      -- height and religion, allowed by both profiles. An unknown height never hides anyone.
      (
        public.dm_in_range(c.height_cm, s.m_height_min, s.m_height_max)
        and public.dm_in_range(s.m_height, c.t_height_min, c.t_height_max)
        and (s.o_religion or public.dm_norm(c.religion_name) = any(s.x_religion))
        and (s.m_rel = '' or public.dm_open(c.t_religion, 'Any religion') or public.dm_fit(s.m_rel, c.t_religion))
      ) as extras
    from cand c cross join stated s
  ),
  scored as materialized (
    select
      g.id, g.created_at, g.gate_open and g.comm_ok as gate, g.gate_open, g.extras,
      g.created_at >= now() - interval '30 days' as is_new,
      coalesce(public.dm_norm(g.current_city) = any(g.m_near), false) as is_near,
      array_position(g.m_near, public.dm_norm(g.current_city)) as near_rank,
      g.m_community is not null and g.community_id = g.m_community as is_comm,
      case when g.gate_open then (
        select cardinality(l) > 0 and ('any community' = any(l) or 'any' = any(l))
        from (select public.dm_list(g.j, 'pref_communities') as l) x
      ) else false end as is_open,
      g.last_seen_at as last_seen,
      g.hide_last_seen is not true and g.last_seen_at >= now() - interval '7 days' as is_active,
      case
        when g.hide_last_seen is true or g.last_seen_at is null then 0
        when g.last_seen_at >= now() - interval '3 days' then 2
        when g.last_seen_at >= now() - interval '30 days' then 1
        else 0
      end as tier,
      coalesce(g.j ->> 'is_subscribed', '') = 'true'
        or coalesce(nullif(g.j ->> 'subscription_until', '')::timestamptz > now(), false) as paid,
      coalesce(g.is_complete, false) as complete,
      case when g.gate_open and g.comm_ok and g.extras and g.m_total > 0 then round(100.0 * (
        public.dm_hit_range(g.height_cm, g.m_height_min, g.m_height_max)
        + case when not g.o_religion and public.dm_norm(g.religion_name) = any(g.x_religion) then 1 else 0 end
        + case when not g.o_diet and public.dm_norm(g.diet) = any(g.x_diet) then 1 else 0 end
        + case when not g.o_country and public.dm_norm(g.current_country) = any(g.x_country) then 1 else 0 end
        + case when not g.o_state and public.dm_norm(g.current_state) = any(g.x_state) then 1 else 0 end
        + case when not g.o_city and public.dm_norm(g.current_city) = any(g.x_city) then 1 else 0 end
        + case when not g.o_edu and public.dm_norm(g.qualification) = any(g.x_edu) then 1 else 0 end
        + case when not g.o_occ and public.dm_norm(g.occupation) = any(g.x_occ) then 1 else 0 end
        + case when not g.o_emp and public.dm_norm(g.employed_in) = any(g.x_emp) then 1 else 0 end
        + case when not g.o_inc and public.dm_norm(g.income_band) = any(g.x_inc) then 1 else 0 end
      ) / g.m_total)::int end as pct
    from gated g
  ),
  -- Smart lists everyone at 60%+ of your other stated choices. If that is under 10 people, it relaxes to 40%, then to
  -- everyone who passes the common four and the height / religion rules, so the tab is never empty while profiles exist. No stated choices: everyone who fits.
  thr as (
    select case
      when count(*) filter (where gate and extras and pct >= 60) >= 10 then 60
      when count(*) filter (where gate and extras and pct >= 40) >= 10 then 40
      else 0 end as v
    from scored
  )
  select s.id, s.created_at, s.gate, s.gate_open, s.extras, s.is_new, s.is_near, s.near_rank, s.is_comm, s.is_open, s.is_active,
    s.last_seen, s.tier, s.paid, s.complete, s.pct,
    s.gate and s.extras and (s.pct is null or s.pct >= thr.v) as smart_in
  from scored s cross join thr
$$;

-- One ordered list per tab, in a single pass over the pool. p_tab null = every tab (plus custom for its count).
create or replace function public.discover_tab_ranked(p_mine uuid, p_near text[] default '{}', p_tab text default null)
returns table (tab text, id uuid, rn bigint, total bigint, pct int)
language sql
stable
security definer
set search_path = ''
as $$
  with pool as materialized (select * from public.discover_pool(p_mine, p_near)),
  tabs as (
    select t from unnest(array['smart', 'new', 'nearby', 'community', 'active', 'open', 'custom']) t
    where p_tab is null or t = p_tab
  )
  select t.t, pl.id,
    row_number() over (
      partition by t.t
      order by
        case when t.t in ('smart', 'community') then coalesce(pl.pct, 0) end desc nulls last,
        case when t.t = 'nearby' then pl.near_rank end asc nulls last,
        case when t.t in ('new', 'custom') then pl.created_at end desc nulls last,
        case when t.t = 'active' then pl.last_seen end desc nulls last,
        pl.paid desc, pl.complete desc, pl.tier desc, pl.created_at desc, pl.id desc
    ) as rn,
    count(*) over (partition by t.t) as total,
    pl.pct
  from tabs t
  join pool pl on case t.t
    when 'custom' then true
    when 'smart' then pl.smart_in
    when 'new' then pl.gate and pl.is_new
    when 'nearby' then pl.gate and pl.is_near
    when 'community' then pl.gate and pl.is_comm
    when 'open' then pl.gate_open and pl.is_open
    when 'active' then pl.gate and pl.is_active
    else false end
$$;

revoke all on function public.discover_pool(uuid, text[]) from public, anon, authenticated;
revoke all on function public.discover_tab_ranked(uuid, text[], text) from public, anon, authenticated;

commit;
