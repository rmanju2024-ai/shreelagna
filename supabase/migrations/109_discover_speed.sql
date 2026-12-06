-- Discover feed speed: lean eligibility, index-friendly anti-joins, cheaper page assembly.

create index if not exists memberships_active_user_idx
  on public.memberships (user_id)
  where status = 'active';

create index if not exists interests_from_to_status_idx
  on public.interests (from_profile_id, to_profile_id, status, created_at);

create index if not exists interests_to_from_status_idx
  on public.interests (to_profile_id, from_profile_id, status, created_at);

-- Lean projection so eligibility can stop after LIMIT without reading wide profile rows.
-- Return type changed from setof profiles, so replace cannot be used.
drop function if exists public.browse_bundle(uuid, text, int);
drop function if exists public.discover_photos(uuid, uuid[]);
drop function if exists public.discover_page(uuid, jsonb, int, int, timestamptz, uuid, boolean);
drop function if exists public.discover_eligible(uuid, uuid[]);

create function public.discover_eligible(p_mine uuid, p_ids uuid[] default null)
returns table (
  id uuid,
  created_at timestamptz,
  created_by uuid,
  profile_type public.profile_type,
  status public.profile_status,
  date_of_birth date,
  religion_id uuid,
  community_id uuid,
  current_country text,
  current_state text,
  native_state text,
  current_city text,
  diet text,
  qualification text,
  income_band text,
  hide_photo_until_accept boolean
)
language sql
stable
as $$
  select
    target.id,
    target.created_at,
    target.created_by,
    target.profile_type,
    target.status,
    target.date_of_birth,
    target.religion_id,
    target.community_id,
    target.current_country,
    target.current_state,
    target.native_state,
    target.current_city,
    target.diet,
    target.qualification,
    target.income_band,
    target.hide_photo_until_accept
  from public.profiles viewer
  join public.app_users account on account.id = viewer.created_by
  left join public.communities viewer_community on viewer_community.id = viewer.community_id
  join public.profiles target on target.profile_type = case viewer.profile_type
    when 'vara' then 'vadhu'::public.profile_type
    when 'vadhu' then 'vara'::public.profile_type
  end
  join public.app_users owner on owner.id = target.created_by
  where viewer.id = p_mine
    and viewer.created_by = auth.uid()
    and viewer.status in ('active', 'pending_review', 'draft', 'hidden', 'on_hold')
    and (account.active_profile_id = viewer.id or not exists (
      select 1 from public.profiles other where other.created_by = viewer.created_by and other.id <> viewer.id
    ))
    and (viewer.community_id is null or viewer_community.name is not null)
    and target.status in ('active', 'pending_review')
    and target.created_by <> viewer.created_by
    and owner.role <> 'admin'
    and (p_ids is null or target.id = any(p_ids))
    and target.hide_from_communities is not null
    and target.hide_from_cities is not null
    and (cardinality(target.hide_from_communities) = 0 or not exists (
      select 1 from unnest(target.hide_from_communities) entry
      where nullif(lower(btrim(viewer_community.name)), '') = lower(btrim(entry))
    ))
    and (cardinality(target.hide_from_cities) = 0 or not exists (
      select 1 from unnest(target.hide_from_cities) entry
      where nullif(lower(btrim(viewer.current_city)), '') = lower(btrim(entry))
    ))
    and not exists (
      select 1 from public.member_blocks b
      where b.blocker_profile_id = viewer.id and b.blocked_profile_id = target.id
    )
    and not exists (
      select 1 from public.member_blocks b
      where b.blocker_profile_id = target.id and b.blocked_profile_id = viewer.id
    )
    and not exists (
      select 1 from public.interests i
      where i.from_profile_id = viewer.id and i.to_profile_id = target.id
        and (i.status in ('declined', 'expired', 'deleted')
          or (i.status = 'pending' and i.created_at <= now() - interval '1200 hours'))
    )
    and not exists (
      select 1 from public.interests i
      where i.from_profile_id = target.id and i.to_profile_id = viewer.id
        and (i.status in ('declined', 'expired', 'deleted')
          or (i.status = 'pending' and i.created_at <= now() - interval '1200 hours'))
    );
$$;

create function public.discover_page(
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
      coalesce(p_filters, '{}'::jsonb) as filters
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
    select case when p_exact then (select count(*) from eligible) end as total, s.*
    from settings s
  ),
  bounds as (
    select stats.*, case when p_exact
      then least(requested, greatest(1, (total + size - 1) / size))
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
          -- Optional / legacy preference keys stay jsonb-driven so older databases
          -- without every pref_* column still compile and run this RPC.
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

create function public.discover_photos(p_mine uuid, p_ids uuid[])
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with eligible as (
    select p.id, p.hide_photo_until_accept,
      exists (
        select 1 from public.interests i where i.status = 'accepted'
          and ((i.from_profile_id = p_mine and i.to_profile_id = p.id)
            or (i.from_profile_id = p.id and i.to_profile_id = p_mine))
      ) as accepted
    from public.discover_eligible(p_mine, coalesce(p_ids, '{}'::uuid[])) p
    where cardinality(p_ids) <= 100 and p.status = 'active'
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id,
    'hideUntilAccept', p.hide_photo_until_accept,
    'accepted', p.accepted,
    'paths', case when p.hide_photo_until_accept is not null
        and (p.hide_photo_until_accept is false or p.accepted) then coalesce((
      select jsonb_agg(m.storage_path order by m.is_primary desc nulls last, m.created_at, m.id)
      from (
        select photo.storage_path, photo.is_primary, photo.created_at, photo.id
        from public.media photo
        where photo.profile_id = p.id and photo.kind = 'photo' and photo.status = 'approved'
          and nullif(btrim(photo.storage_path), '') is not null
        order by photo.is_primary desc nulls last, photo.created_at, photo.id
        limit 3
      ) m
    ), '[]'::jsonb) else '[]'::jsonb end
  )), '[]'::jsonb)
  from eligible p;
$$;

create function public.browse_bundle(p_mine uuid, p_want text default null, p_limit int default 60)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'rows', public.discover_page(p_mine, '{}', 1, greatest(1, least(coalesce(p_limit, 60), 100)))->'rows',
    'viewed_you', '[]'::jsonb,
    'you_viewed', '[]'::jsonb
  );
$$;

revoke all on function public.discover_eligible(uuid, uuid[]) from public, anon, authenticated;
revoke all on function public.discover_page(uuid, jsonb, int, int, timestamptz, uuid, boolean),
  public.discover_photos(uuid, uuid[]), public.browse_bundle(uuid, text, int) from public, anon;
grant execute on function public.discover_page(uuid, jsonb, int, int, timestamptz, uuid, boolean),
  public.discover_photos(uuid, uuid[]), public.browse_bundle(uuid, text, int) to authenticated;

analyze public.interests;
analyze public.memberships;
analyze public.profiles;
