-- Discover privacy is part of candidate selection, before limits and counts.
create index if not exists profiles_discover_created_idx
  on public.profiles (profile_type, created_at desc, id desc)
  where status in ('active', 'pending_review');

create or replace function public.discover_eligible(p_mine uuid, p_ids uuid[] default null)
returns setof public.profiles
language sql
stable
as $$
  -- The secured wrappers set an empty search_path. Keep this private helper
  -- inlinable so the caller's keyset/limit can use the profile index.
  select target.*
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
    and not exists (
      select 1 from unnest(target.hide_from_communities) entry
      where nullif(lower(btrim(viewer_community.name)), '') = lower(btrim(entry))
    )
    and not exists (
      select 1 from unnest(target.hide_from_cities) entry
      where nullif(lower(btrim(viewer.current_city)), '') = lower(btrim(entry))
    )
    and not exists (
      select 1 from public.member_blocks b
      where (b.blocker_profile_id = viewer.id and b.blocked_profile_id = target.id)
         or (b.blocker_profile_id = target.id and b.blocked_profile_id = viewer.id)
    )
    and not exists (
      select 1 from public.interests i
      where ((i.from_profile_id = viewer.id and i.to_profile_id = target.id)
          or (i.from_profile_id = target.id and i.to_profile_id = viewer.id))
        and (i.status in ('declined', 'expired', 'deleted')
          or (i.status = 'pending' and i.created_at <= now() - interval '1200 hours'))
    );
$$;

-- Match the existing card filters: OR within a facet, AND across facets.
create or replace function public.discover_facet(p_selected jsonb, p_value text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case
    when p_selected is null then true
    when jsonb_typeof(p_selected) <> 'array' then false
    when jsonb_array_length(p_selected) = 0 then true
    else exists (
      select 1 from jsonb_array_elements_text(p_selected) selection
      where lower(btrim(selection)) = lower(btrim(p_value))
    )
  end;
$$;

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
      (p_filters->>'ageMax')::int as age_max
  ),
  eligible as not materialized (
    select p.id, p.created_at
    from public.discover_eligible(p_mine) p
    left join public.religions religion on religion.id = p.religion_id
    left join public.communities community on community.id = p.community_id
    cross join settings s
    where ((p_after_created is null and p_after_id is null)
        or (p.created_at, p.id) < (p_after_created, p_after_id))
      and (s.age_min is null or (p.date_of_birth <= current_date and
        extract(year from age(current_date, p.date_of_birth)) >= s.age_min))
      and (s.age_max is null or (p.date_of_birth <= current_date and
        extract(year from age(current_date, p.date_of_birth)) <= s.age_max))
      and (p_filters = '{}'::jsonb or (
        public.discover_facet(p_filters->'kind', p.profile_type::text)
        and public.discover_facet(p_filters->'country', p.current_country)
        and public.discover_facet(p_filters->'state', coalesce(nullif(btrim(p.current_state), ''), p.native_state))
        and public.discover_facet(p_filters->'city', p.current_city)
        and public.discover_facet(p_filters->'religion', religion.name)
        and public.discover_facet(p_filters->'community', community.name)
        and public.discover_facet(p_filters->'lifestyle', p.diet)
        and public.discover_facet(p_filters->'education', case when p.status = 'active' then p.qualification end)
        and public.discover_facet(p_filters->'income', case when p.status = 'active' then p.income_band end)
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
      select jsonb_agg(
        -- Optional / legacy preference keys are read from the row, not named as
        -- physical columns: old databases may only have pref_community_mode.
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
            select 1 from public.memberships m where m.user_id = p.created_by
              and m.status = 'active' and (m.ends_at is null or m.ends_at > now())
          )
        ) order by s.created_at desc, s.id desc
      )
      from selected s
      join public.profiles p on p.id = s.id
      left join public.religions r on r.id = p.religion_id
      left join public.communities c on c.id = p.community_id
    ), '[]'::jsonb)
  );
$$;

-- Recheck eligibility at media-read time; ranking never needs storage paths.
-- For members this is the SQL equivalent of photosVisible, scoped to the working pair.
create or replace function public.discover_photos(p_mine uuid, p_ids uuid[])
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

-- Keep the 083 RPC signature callable during rollout, but remove media paths.
-- Its only application caller used the listed rows, never the extras/view history.
create or replace function public.browse_bundle(p_mine uuid, p_want text default null, p_limit int default 60)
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

revoke all on function public.discover_eligible(uuid, uuid[]), public.discover_facet(jsonb, text) from public, anon, authenticated;
revoke all on function public.discover_page(uuid, jsonb, int, int, timestamptz, uuid, boolean),
  public.discover_photos(uuid, uuid[]), public.browse_bundle(uuid, text, int) from public, anon;
grant execute on function public.discover_page(uuid, jsonb, int, int, timestamptz, uuid, boolean),
  public.discover_photos(uuid, uuid[]), public.browse_bundle(uuid, text, int) to authenticated;
