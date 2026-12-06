-- Claim gates in RPCs + tighter ticket updates + admin-only free plan grants.
begin;

-- Tickets: only the assignee may save work through the desk RPC.
create or replace function public.save_desk_ticket_work(
  p_ticket_id uuid, p_status public.ticket_status, p_note text, p_reply text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_ticket public.tickets%rowtype;
  v_note text := nullif(btrim(p_note, E' \t\n\r'), '');
  v_reply text := nullif(btrim(p_reply, E' \t\n\r'), '');
begin
  if v_actor is null or not public.is_staff()
    or (p_status is null and v_note is null and v_reply is null)
    or char_length(v_note) > 2000 or char_length(v_reply) > 2000 then
    return false;
  end if;

  select * into v_ticket from public.tickets where id = p_ticket_id for update;
  if not found or (v_reply is not null and not v_ticket.owner_verified) then
    return false;
  end if;
  if v_ticket.assigned_to is distinct from v_actor then
    return false;
  end if;

  if p_status is not null and p_status is distinct from v_ticket.status then
    update public.tickets
    set status = p_status, resolved_at = case when p_status = 'done' then now() else null end
    where id = p_ticket_id;
  end if;

  if v_note is not null then
    insert into public.ticket_notes (ticket_id, body, created_by, ticket_status)
      values (p_ticket_id, v_note, v_actor, coalesce(p_status, v_ticket.status)::text);
  end if;
  if v_reply is not null then
    insert into public.ticket_replies (ticket_id, sender, body, created_by)
      values (p_ticket_id, 'staff', v_reply, v_actor);
  end if;
  return true;
end;
$$;

-- Profile status: assignee only.
create or replace function public.save_desk_profile_status(
  p_profile_id uuid, p_version timestamptz, p_status text, p_note text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  saved public.profile_status;
  actor uuid := auth.uid();
begin
  if actor is null or not public.is_staff()
    or p_status is null or p_status not in ('pending_review', 'draft', 'on_hold', 'active', 'hidden', 'married', 'banned')
  then return false; end if;

  update public.profiles p set
    status = p_status::public.profile_status,
    trust_review_note = coalesce(nullif(left(btrim(p_note), 500), ''), p.trust_review_note)
  where p.id = p_profile_id and p.updated_at = p_version
    and p.assigned_to = actor
    and exists (
      select 1 from public.app_users owner
      where owner.id = p.created_by
        and (owner.role <> 'admin' or exists (select 1 from public.app_users a where a.id = actor and a.role = 'admin'))
    )
  returning p.status into saved;
  if not found then return false; end if;
  if saved::text is distinct from p_status then
    raise exception 'Could not save Desk profile status';
  end if;

  if saved = 'active' then
    update public.media m set status = 'approved', review_reason = null
    where m.profile_id = p_profile_id and m.status = 'pending';
  end if;
  return true;
end;
$$;

-- Verification decisions must be made by the current assignee.
create or replace function public.save_desk_verification_decision(
  p_case_id uuid, p_version timestamptz, p_status text, p_note text, p_staff_id uuid
)
returns table (profile_id uuid, document_type text, version timestamptz)
language plpgsql
set search_path = ''
as $$
declare
  target public.profile_verification_cases%rowtype;
  saved_at timestamptz;
  closed boolean := p_status in ('approved', 'rejected', 'expired', 'withdrawn');
begin
  if p_status is null or p_status not in ('requested', 'in_review', 'appealed', 'approved', 'rejected', 'expired', 'withdrawn')
    or (p_status = 'rejected' and nullif(btrim(p_note), '') is null)
    or not exists (select 1 from public.app_users u where u.id = p_staff_id and u.role in ('admin', 'service'))
  then
    return;
  end if;

  select c.* into target from public.profile_verification_cases c where c.id = p_case_id;
  if not found then return; end if;
  if target.assigned_to is distinct from p_staff_id then return; end if;

  perform 1 from public.profiles p where p.id = target.profile_id for no key update;

  saved_at := clock_timestamp();
  update public.profile_verification_cases c set
    status = p_status,
    reviewer_user_id = p_staff_id,
    review_note = nullif(left(btrim(p_note), 500), ''),
    rejection_reason = case when p_status = 'rejected' then left(btrim(p_note), 500) end,
    reviewed_at = case when closed then saved_at end,
    recheck_due_at = case when p_status = 'approved' then saved_at + interval '730 days' end,
    evidence_delete_after = case when closed then saved_at else c.evidence_delete_after end,
    evidence_cleaned_at = case when closed and c.status = p_status then c.evidence_cleaned_at end,
    evidence_cleanup_retry_at = null,
    updated_at = saved_at
  where c.id = p_case_id and c.updated_at = p_version and c.assigned_to = p_staff_id
  returning c.* into target;
  if not found then return; end if;

  if target.document_type = 'identity' and p_status = 'approved' then
    update public.profiles p set trust_tier = 'identity_checked' where p.id = target.profile_id;
  elsif target.document_type = 'identity' and closed then
    update public.profiles p set trust_tier = 'details_reviewed'
    where p.id = target.profile_id and p.trust_tier = 'identity_checked'
      and not exists (
        select 1 from public.profile_verification_cases c
        where c.profile_id = p.id and c.document_type = 'identity' and c.status = 'approved'
      );
  end if;
  return query select target.profile_id, target.document_type, target.updated_at;
end;
$$;

-- Direct ticket updates: claim unassigned, edit own, or admin reassign.
-- Service role still bypasses for house routing when configured.
drop policy if exists tickets_staff_update on public.tickets;
create policy tickets_staff_update on public.tickets
  for update using (
    public.is_staff()
    and (assigned_to is null or assigned_to = auth.uid() or public.is_admin())
  )
  with check (
    public.is_staff()
    and (assigned_to = auth.uid() or public.is_admin())
  );

-- Free plan grants require admin; paid confirm/decline stay available to staff.
create or replace function public.write_desk_membership(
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
  if p_operation = 'grant' and not public.is_admin() then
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

commit;
