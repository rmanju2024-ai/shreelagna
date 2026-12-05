begin;

-- Desk writes across different profiles of the same account share one lock.
-- The membership row is locked/re-read AFTER the account: members can edit
-- their own pending request without going through this RPC.
create function public.write_desk_membership(
  p_operation text,
  p_membership_id uuid,
  p_expected_plan_code text default null,
  p_expected_profile_id uuid default null,
  p_member_code text default null,
  p_note text default null,
  p_months integer default null
)
returns table (
  outcome text, membership_id uuid, user_id uuid, profile_id uuid,
  plan_code text, plan_name text, notice_ends_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := auth.uid();
  owner_id uuid;
  owner_role text;
  target_profile uuid;
  target public.memberships%rowtype;
  plan public.member_plans%rowtype;
  changed_at timestamptz;
  date_base timestamp;
  month_start timestamp;
  new_end timestamptz;
  months integer;
begin
  if not public.is_staff() then
    outcome := 'forbidden'; return next; return;
  end if;
  if p_membership_id is null or p_operation is null
    or p_operation not in ('confirm', 'decline', 'grant', 'extend', 'refund', 'invoice_note')
    or (p_operation in ('confirm', 'decline', 'grant') and nullif(p_expected_plan_code, '') is null)
    or (p_operation = 'extend' and (p_months is null or p_months not between 1 and 24))
    or (p_operation = 'invoice_note' and nullif(btrim(p_note), '') is null)
  then
    outcome := 'invalid'; return next; return;
  end if;

  if p_operation = 'grant' then
    select p.id, p.created_by into target_profile, owner_id
    from public.profiles p where p.member_code = p_member_code;
  else
    select m.user_id into owner_id from public.memberships m where m.id = p_membership_id;
  end if;
  if not found then
    outcome := 'not_found'; return next; return;
  end if;

  select u.role::text into owner_role from public.app_users u where u.id = owner_id for no key update;
  if not found then
    outcome := 'not_found'; return next; return;
  end if;

  if p_operation = 'grant' then
    if owner_role = 'admin' then
      outcome := 'admin_account'; return next; return;
    end if;
    perform 1 from public.profiles p
    where p.id = target_profile and p.created_by = owner_id and p.member_code = p_member_code
    for share;
    if not found then
      outcome := 'not_found'; return next; return;
    end if;

    -- The grant form supplies the new membership ID as its idempotency key.
    -- A replay after a lost response must not apply another bonus or alert.
    select m.* into target from public.memberships m where m.id = p_membership_id;
    if found then
      outcome := case when target.source = 'grant' and target.user_id = owner_id
        and target.profile_id = target_profile and target.plan_code = p_expected_plan_code
        then 'already_granted' else 'invalid' end;
      return next; return;
    end if;
  else
    select m.* into target from public.memberships m
    where m.id = p_membership_id and m.user_id = owner_id for update;
    if not found then
      outcome := 'not_found'; return next; return;
    end if;
    target_profile := target.profile_id;
    if p_operation in ('confirm', 'decline') then
      if target.status <> 'pending' then
        outcome := 'not_pending'; return next; return;
      end if;
      if target.plan_code is distinct from p_expected_plan_code
        or target.profile_id is distinct from p_expected_profile_id
      then
        outcome := 'request_changed'; return next; return;
      end if;
    elsif target.status <> 'active' then
      outcome := 'not_active'; return next; return;
    end if;
  end if;

  changed_at := clock_timestamp();
  if p_operation in ('grant', 'confirm') then
    select p.* into plan from public.member_plans p where p.code = p_expected_plan_code;
    if not found then
      outcome := 'plan_not_found'; return next; return;
    end if;
    months := least(36, greatest(1, plan.months));
    date_base := changed_at at time zone 'UTC';
  elsif p_operation = 'extend' then
    months := p_months;
    date_base := coalesce(target.ends_at, changed_at) at time zone 'UTC';
  end if;
  if months is not null then
    -- Preserve setUTCMonth behavior, including overflow from long months.
    month_start := date_trunc('month', date_base);
    new_end := (month_start + make_interval(months => months) + (date_base - month_start)) at time zone 'UTC';
  end if;

  if p_operation = 'grant' then
    update public.memberships m set status = 'cancelled'
    where m.profile_id = target_profile and m.status = 'pending';
  end if;

  if p_operation in ('grant', 'confirm') then
    if plan.code = 'plus5' then
      update public.app_users u set interest_bonus = greatest(0, u.interest_bonus) + 5 where u.id = owner_id;
      if not found then raise exception 'Could not apply membership bonus'; end if;
    else
      -- Profile-bound coverage replaces only that profile. Legacy requests
      -- without a profile retain the previous account-wide fallback.
      update public.memberships m set status = 'cancelled'
      where m.status = 'active' and (
        m.profile_id = target_profile or (target_profile is null and m.user_id = owner_id)
      );
    end if;

    if p_operation = 'grant' then
      insert into public.memberships as m (
        id, user_id, profile_id, plan_code, source, status, note,
        starts_at, ends_at, activated_at, activated_by
      ) values (
        p_membership_id, owner_id, target_profile, plan.code, 'grant',
        case when plan.code = 'plus5' then 'cancelled' else 'active' end,
        case when plan.code = 'plus5' then 'Five more applied' end,
        case when plan.code <> 'plus5' then changed_at end,
        case when plan.code <> 'plus5' then new_end end,
        changed_at, case when plan.code <> 'plus5' then actor_id end
      ) returning m.* into target;
    elsif plan.code = 'plus5' then
      update public.memberships m
      set status = 'cancelled', note = 'Five more applied', activated_at = changed_at
      where m.id = target.id returning m.* into target;
    else
      update public.memberships m
      set status = 'active', starts_at = changed_at, ends_at = new_end,
        activated_at = changed_at, activated_by = actor_id
      where m.id = target.id returning m.* into target;
    end if;

    plan_name := left(btrim(plan.name), 40);
    -- Preserve product behavior: all grants and regular confirmations notify,
    -- but confirming a Five More purchase does not.
    if p_operation = 'grant' or plan.code <> 'plus5' then
      notice_ends_at := new_end;
    end if;
  elsif p_operation = 'decline' then
    update public.memberships m set status = 'cancelled' where m.id = target.id returning m.* into target;
  elsif p_operation = 'refund' then
    update public.memberships m set status = 'cancelled',
      note = coalesce('Refunded: ' || nullif(left(btrim(p_note), 500), ''), 'Refunded')
    where m.id = target.id returning m.* into target;
  elsif p_operation = 'extend' then
    update public.memberships m set ends_at = new_end where m.id = target.id returning m.* into target;
  elsif p_operation = 'invoice_note' then
    update public.memberships m set note = left(btrim(p_note), 500) where m.id = target.id returning m.* into target;
  end if;
  if not found then raise exception 'Could not write membership'; end if;

  outcome := 'applied';
  membership_id := target.id;
  user_id := target.user_id;
  profile_id := target.profile_id;
  plan_code := target.plan_code;
  return next;
end;
$$;

-- Change the chosen card and clear the other recommendations together.
-- A duplicate add or missing save must leave the previous recommendation intact.
create function public.write_desk_plan_catalog(p_operation text, p_plan jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  plan public.member_plans%rowtype;
begin
  if not coalesce(public.is_admin(), false) then return 'forbidden'; end if;
  if p_operation is null or p_operation not in ('add', 'save') then return 'invalid'; end if;
  plan := jsonb_populate_record(null::public.member_plans, p_plan);
  if plan.code is null or plan.code !~ '^[a-z][a-z0-9_-]{0,31}$'
    or plan.code = 'welcome' or nullif(btrim(plan.name), '') is null
  then
    return 'invalid';
  end if;

  lock table public.member_plans in share row exclusive mode;
  if p_operation = 'add' then
    insert into public.member_plans (
      code, name, tagline, months, price_inr, featured, for_sale, sort_order, interest_limit, perks
    ) values (
      plan.code, plan.name, plan.tagline, plan.months, plan.price_inr, plan.featured,
      plan.for_sale, plan.sort_order, plan.interest_limit, plan.perks
    ) on conflict (code) do nothing;
    if not found then return 'duplicate'; end if;
  else
    update public.member_plans p set
      name = plan.name, tagline = plan.tagline, months = plan.months, price_inr = plan.price_inr,
      featured = plan.featured, for_sale = plan.for_sale, sort_order = plan.sort_order,
      interest_limit = plan.interest_limit, perks = plan.perks
    where p.code = plan.code;
    if not found then return 'not_found'; end if;
  end if;
  if plan.featured then
    update public.member_plans p set featured = false where p.code <> plan.code and p.featured;
  end if;
  return 'applied';
end;
$$;

revoke all on function public.write_desk_membership(text, uuid, text, uuid, text, text, integer) from public, anon, authenticated;
grant execute on function public.write_desk_membership(text, uuid, text, uuid, text, text, integer) to authenticated;
revoke all on function public.write_desk_plan_catalog(text, jsonb) from public, anon, authenticated;
grant execute on function public.write_desk_plan_catalog(text, jsonb) to authenticated;

commit;
