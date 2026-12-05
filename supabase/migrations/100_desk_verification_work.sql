begin;

alter table public.profile_verification_cases
  add column if not exists evidence_cleaned_at timestamptz,
  add column if not exists evidence_cleanup_retry_at timestamptz;

create index if not exists verification_cleanup_due_idx
  on public.profile_verification_cases (evidence_delete_after, id)
  where evidence_cleaned_at is null and status in ('approved', 'rejected', 'expired', 'withdrawn');

-- Only one request leases a row at a time; a timeout or storage failure leaves
-- it eligible for another attempt without blocking the Desk page.
create or replace function public.lease_verification_evidence_cleanup()
returns table (case_id uuid, profile_id uuid, version timestamptz)
language sql
set search_path = ''
as $$
  with due as (
    select c.id from public.profile_verification_cases c
    where c.evidence_cleaned_at is null
      and c.status in ('approved', 'rejected', 'expired', 'withdrawn')
      and c.evidence_delete_after <= now()
      and (c.evidence_cleanup_retry_at is null or c.evidence_cleanup_retry_at <= now())
    order by c.evidence_delete_after, c.id
    limit 8
    for update skip locked
  )
  update public.profile_verification_cases c
  set evidence_cleanup_retry_at = now() + interval '5 minutes'
  from due where c.id = due.id
  returning c.id, c.profile_id, c.updated_at;
$$;

-- Check the version the staff member actually reviewed and update the
-- verification badge in the same transaction as the decision.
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
  -- Serialize decisions on the same profile, including decisions for different cases.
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
  where c.id = p_case_id and c.updated_at = p_version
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

revoke all on function public.lease_verification_evidence_cleanup() from public, anon, authenticated;
grant execute on function public.lease_verification_evidence_cleanup() to service_role;
revoke all on function public.save_desk_verification_decision(uuid, timestamptz, text, text, uuid) from public, anon, authenticated;
grant execute on function public.save_desk_verification_decision(uuid, timestamptz, text, text, uuid) to service_role;

commit;
