-- Members can withdraw an open identity check. Existing statuses stay valid.
alter table public.profile_verification_cases
  drop constraint if exists profile_verification_cases_status_check;

alter table public.profile_verification_cases
  add constraint profile_verification_cases_status_check
  check (status in ('requested', 'in_review', 'approved', 'rejected', 'appealed', 'expired', 'withdrawn'));
