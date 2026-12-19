-- Discover tabs, counted and listed in the database so every number is exact.
--
--   discover_tab_home(p_mine, p_near, p_per_tab, p_trail)
--       exact count for every tab, plus the first page of each tab (and a short id trail for swiping)
--   discover_tab_page(p_mine, p_tab, p_near, p_page, p_limit, p_ids_only)
--       one tab, page by page (the first 1000 profiles are browsable; the total is always exact)
--
-- Tabs: smart, new, nearby, community, open (Caste no bar), active (Recently active), custom (All profiles).
--
-- Hidden "fits both of us" gate (every tab except custom): age, marital status, religion and height must be
-- allowed by BOTH profiles' stated preferences; mother tongue by yours. An empty or "any" choice never restricts.
-- Preferences are read from the physical column, its legacy column, or the legacy JSON bag in
-- pref_community_mode, so databases that never got pref_religions / pref_communities / pref_states /
-- pref_cities still work.
--
-- Everything reads through discover_eligible(), so blocks, hide-from rules and declined interests still apply.
-- The app falls back to its in-app ranking when these functions are missing, so deploy order does not matter.

begin;

create or replace function public.dm_norm(t text)
returns text language sql immutable parallel safe
as $$ select lower(btrim(coalesce(t, ''))) $$;

create or replace function public.dm_mkey(t text)
returns text language sql immutable parallel safe
as $$ select lower(regexp_replace(btrim(coalesce(t, '')), '[\s-]+', '_', 'g')) $$;

-- The legacy preference bag is JSON stored as text; anything that does not parse is treated as empty.
create or replace function public.dm_bag(t text)
returns jsonb language plpgsql immutable parallel safe set search_path = ''
as $$
begin
  if t is null or left(btrim(t), 1) <> '{' then return '{}'::jsonb; end if;
  return t::jsonb;
exception when others then
  return '{}'::jsonb;
end;
$$;

create or replace function public.dm_items(v jsonb)
returns text[] language sql immutable parallel safe
as $$
  select case jsonb_typeof(v)
    when 'array' then array(
      select public.dm_norm(x) from jsonb_array_elements_text(v) x where public.dm_norm(x) <> '')
    when 'string' then array(
      select public.dm_norm(x) from unnest(regexp_split_to_array(v #>> '{}', '[,|]')) x where public.dm_norm(x) <> '')
    else '{}'::text[]
  end
$$;

-- A member's saved choices for one facet: column, then legacy column, then the legacy bag. Lower-cased.
create or replace function public.dm_list(p jsonb, k text, legacy text default null)
returns text[] language plpgsql stable parallel safe set search_path = ''
as $$
declare
  found text[];
begin
  found := public.dm_items(p -> k);
  if cardinality(found) > 0 then return found; end if;
  if legacy is not null then
    found := public.dm_items(p -> legacy);
    if cardinality(found) > 0 then return found; end if;
  end if;
  return public.dm_items(public.dm_bag(p ->> 'pref_community_mode') -> k);
end;
$$;

-- Nothing chosen, or "any": no restriction.
create or replace function public.dm_open(prefs text[], any_label text)
returns boolean language sql immutable parallel safe
as $$
  select cardinality(prefs) = 0 or 'any' = any(prefs) or 'any employment' = any(prefs)
    or public.dm_norm(any_label) = any(prefs)
$$;

-- The value is one of the chosen options (a choice such as "Hindu / Lingayat" lists several).
create or replace function public.dm_fit(val text, prefs text[])
returns boolean language sql immutable parallel safe
as $$
  select public.dm_norm(val) <> '' and exists (
    select 1 from unnest(prefs) l
    where l = public.dm_norm(val)
      or public.dm_norm(val) = any(regexp_split_to_array(l, '\s*[:/,;|]\s*'))
  )
$$;

-- Every chosen option plus the parts of combined choices ("Hindu / Lingayat"), so one lookup answers "is it chosen".
create or replace function public.dm_expand(prefs text[])
returns text[] language sql immutable parallel safe
as $$
  select coalesce(array_agg(distinct x.part), '{}'::text[])
  from (
    select l as part from unnest(prefs) l
    union
    select btrim(p) from unnest(prefs) l, unnest(regexp_split_to_array(l, '[:/,;|]')) p where btrim(p) <> ''
  ) x
$$;

-- 1 when a restricted facet matches, 0 otherwise (also 0 when the facet is unrestricted: it is not counted).
create or replace function public.dm_hit(val text, prefs text[], any_label text)
returns int language sql immutable parallel safe
as $$ select case when public.dm_open(prefs, any_label) then 0 when public.dm_fit(val, prefs) then 1 else 0 end $$;

-- No range stated, or the value is unknown, or the value sits inside it.
create or replace function public.dm_in_range(val numeric, lo numeric, hi numeric)
returns boolean language sql immutable parallel safe
as $$ select lo is null or hi is null or lo > hi or val is null or val between lo and hi $$;

create or replace function public.dm_hit_range(val numeric, lo numeric, hi numeric)
returns int language sql immutable parallel safe
as $$ select case when lo is null or hi is null or lo > hi then 0 when val between lo and hi then 1 else 0 end $$;

-- Every eligible profile for p_mine with its tab flags. Internal: callers use the functions further down.
create or replace function public.discover_pool(p_mine uuid, p_near text[] default '{}')
returns table (
  id uuid,
  created_at timestamptz,
  gate boolean,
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
    -- How many facets the viewer restricted: the denominator of the Smart score.
    select me.*,
      (case when m_age_min is not null and m_age_max is not null and m_age_min <= m_age_max then 1 else 0 end)
      + (case when m_height_min is not null and m_height_max is not null and m_height_min <= m_height_max then 1 else 0 end)
      + (case when o_marital then 0 else 1 end) + (case when o_religion then 0 else 1 end)
      + (case when o_tongue then 0 else 1 end) + (case when o_diet then 0 else 1 end)
      + (case when o_community then 0 else 1 end) + (case when o_country then 0 else 1 end)
      + (case when o_state then 0 else 1 end) + (case when o_city then 0 else 1 end)
      + (case when o_edu then 0 else 1 end) + (case when o_occ then 0 else 1 end)
      + (case when o_emp then 0 else 1 end) + (case when o_inc then 0 else 1 end) as m_total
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
      rel.name as religion_name, com.name as community_name
    from public.discover_eligible(p_mine) e
    join public.profiles pr on pr.id = e.id
    cross join lateral (select to_jsonb(pr) as j) x
    left join public.religions rel on rel.id = e.religion_id
    left join public.communities com on com.id = e.community_id
  ),
  gated as materialized (
    select c.*, s.*,
      case when
        -- age: your range allows them, and theirs allows you
        (s.m_age_min is null or s.m_age_max is null or s.m_age_min > s.m_age_max
          or coalesce(c.yrs between s.m_age_min and s.m_age_max, false))
        and (c.t_age_min is null or c.t_age_max is null or c.t_age_min > c.t_age_max
          or s.m_yrs is null or s.m_yrs between c.t_age_min and c.t_age_max)
        -- height (an unknown height is never a reason to hide someone)
        and public.dm_in_range(c.height_cm, s.m_height_min, s.m_height_max)
        and public.dm_in_range(s.m_height, c.t_height_min, c.t_height_max)
      then (
        -- marital status, both ways
        (s.o_marital or public.dm_mkey(c.marital_status) = any(s.l_marital))
        and (s.m_mk = '' or cardinality(c.t_marital) = 0 or 'any' = any(c.t_marital) or s.m_mk = any(c.t_marital))
        -- religion, both ways
        and (s.o_religion or public.dm_norm(c.religion_name) = any(s.x_religion))
        and (s.m_rel = '' or public.dm_open(c.t_religion, 'Any religion') or public.dm_fit(s.m_rel, c.t_religion))
        -- mother tongue: yours only
        and (s.o_tongue or public.dm_norm(c.mother_tongue) = any(s.x_tongue))
      ) else false end as gate
    from cand c cross join stated s
  ),
  scored as materialized (
    select
      g.id, g.created_at, g.gate,
      g.created_at >= now() - interval '30 days' as is_new,
      coalesce(public.dm_norm(g.current_city) = any(g.m_near), false) as is_near,
      array_position(g.m_near, public.dm_norm(g.current_city)) as near_rank,
      g.m_community is not null and g.community_id = g.m_community as is_comm,
      case when g.gate then (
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
      case when g.gate and g.m_total > 0 then round(100.0 * (
        public.dm_hit_range(g.yrs, g.m_age_min, g.m_age_max)
        + public.dm_hit_range(g.height_cm, g.m_height_min, g.m_height_max)
        + case when not g.o_marital and public.dm_mkey(g.marital_status) = any(g.l_marital) then 1 else 0 end
        + case when not g.o_religion and public.dm_norm(g.religion_name) = any(g.x_religion) then 1 else 0 end
        + case when not g.o_tongue and public.dm_norm(g.mother_tongue) = any(g.x_tongue) then 1 else 0 end
        + case when not g.o_diet and public.dm_norm(g.diet) = any(g.x_diet) then 1 else 0 end
        + case when not g.o_community and public.dm_norm(g.community_name) = any(g.x_community) then 1 else 0 end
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
  -- Smart lists everyone at 60%+ of your stated choices. If that is under 10 people, it relaxes to 40%, then to
  -- everyone who fits the gate, so the tab is never empty while profiles exist. No stated choices: everyone who fits.
  thr as (
    select case
      when count(*) filter (where gate and pct >= 60) >= 10 then 60
      when count(*) filter (where gate and pct >= 40) >= 10 then 40
      else 0 end as v
    from scored
  )
  select s.id, s.created_at, s.gate, s.is_new, s.is_near, s.near_rank, s.is_comm, s.is_open, s.is_active,
    s.last_seen, s.tier, s.paid, s.complete, s.pct,
    s.gate and (s.pct is null or s.pct >= thr.v) as smart_in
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
    select t from unnest(array['smart', 'new', 'nearby', 'community', 'open', 'active', 'custom']) t
    where p_tab is null or t = p_tab
  )
  select t.t, pl.id,
    row_number() over (
      partition by t.t
      order by
        case when t.t = 'smart' then coalesce(pl.pct, 0) end desc nulls last,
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
    when 'open' then pl.gate and pl.is_open
    when 'active' then pl.gate and pl.is_active
    else false end
$$;

-- The card fields Discover needs, for a set of ids. Internal: it must never be callable with arbitrary ids.
create or replace function public.discover_pack_rows(p_ids uuid[], p_pct jsonb default '{}')
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(x.row_json), '[]'::jsonb)
  from (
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
        ),
        'match_pct', coalesce(p_pct -> (p.id::text), 'null'::jsonb)
      ) as row_json
    from public.profiles p
    left join public.religions r on r.id = p.religion_id
    left join public.communities c on c.id = p.community_id
    where p.id = any(p_ids)
  ) x
$$;

-- Exact count for every tab, the first page of each, and a short id trail for swiping between profiles.
create or replace function public.discover_tab_home(
  p_mine uuid,
  p_near text[] default '{}',
  p_per_tab int default 10,
  p_trail int default 100
)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with r as materialized (select * from public.discover_tab_ranked(p_mine, p_near)),
  counts as (select tab, max(total) as n from r group by tab),
  per as (select greatest(0, least(coalesce(p_per_tab, 10), 50)) as n, greatest(0, least(coalesce(p_trail, 100), 1000)) as trail),
  keep as (
    select r.* from r cross join per
    where r.tab <> 'custom' and r.rn <= greatest(per.n, per.trail)
  ),
  shown as (
    select keep.* from keep cross join per where keep.rn <= per.n
  )
  select jsonb_build_object(
    'counts', (
      select jsonb_object_agg(t, coalesce(c.n, 0))
      from unnest(array['smart', 'new', 'nearby', 'community', 'open', 'active', 'custom']) t
      left join counts c on c.tab = t
    ),
    'ids', (
      select coalesce(jsonb_object_agg(k.tab, k.ids), '{}'::jsonb)
      from (select tab, jsonb_agg(id order by rn) as ids from keep group by tab) k
    ),
    'shown', (
      select coalesce(jsonb_object_agg(s.tab, s.ids), '{}'::jsonb)
      from (select tab, jsonb_agg(id order by rn) as ids from shown group by tab) s
    ),
    'rows', public.discover_pack_rows(
      (select coalesce(array_agg(distinct id), '{}'::uuid[]) from shown),
      (select coalesce(jsonb_object_agg(id::text, pct), '{}'::jsonb) from shown where pct is not null)
    )
  )
$$;

-- One tab, page by page. total is exact; only the first 1000 are browsable.
-- p_ids_only returns up to 1000 ids (swiping trail) without the card rows.
create or replace function public.discover_tab_page(
  p_mine uuid,
  p_tab text,
  p_near text[] default '{}',
  p_page int default 1,
  p_limit int default 10,
  p_ids_only boolean default false
)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with s as (
    select greatest(1, least(coalesce(p_limit, 10), 100)) as size,
      least(greatest(1, coalesce(p_page, 1)), 100) as page
  ),
  r as materialized (
    select * from public.discover_tab_ranked(p_mine, p_near, p_tab) where rn <= 1000
  ),
  picked as (
    select r.* from r cross join s
    where p_ids_only or (r.rn > (s.page - 1) * s.size and r.rn <= s.page * s.size)
  )
  select jsonb_build_object(
    'total', coalesce((select max(total) from r), 0),
    'page', (select page from s),
    'ids', (select coalesce(jsonb_agg(id order by rn), '[]'::jsonb) from picked),
    'rows', case when p_ids_only then '[]'::jsonb else public.discover_pack_rows(
      (select coalesce(array_agg(id), '{}'::uuid[]) from picked),
      (select coalesce(jsonb_object_agg(id::text, pct), '{}'::jsonb) from picked where pct is not null)
    ) end
  )
$$;

revoke all on function public.discover_pool(uuid, text[]) from public, anon, authenticated;
revoke all on function public.discover_tab_ranked(uuid, text[], text) from public, anon, authenticated;
revoke all on function public.discover_pack_rows(uuid[], jsonb) from public, anon, authenticated;
revoke all on function public.discover_tab_home(uuid, text[], int, int) from public, anon;
revoke all on function public.discover_tab_page(uuid, text, text[], int, int, boolean) from public, anon;
grant execute on function public.discover_tab_home(uuid, text[], int, int) to authenticated;
grant execute on function public.discover_tab_page(uuid, text, text[], int, int, boolean) to authenticated;

commit;
