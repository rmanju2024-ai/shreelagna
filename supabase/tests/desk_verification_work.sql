-- Run against an empty disposable PostgreSQL database.
create role anon;
create role authenticated;
create role service_role;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
create table public.app_users (id uuid primary key, role text);
create table public.profiles (id uuid primary key, created_by uuid references public.app_users, trust_tier text);

\ir ../migrations/068_verification_case_workflow.sql
\ir ../migrations/094_verification_withdraw.sql
\ir ../migrations/098_one_open_verification_review.sql
\ir ../migrations/100_desk_verification_work.sql

insert into public.app_users values
  ('00000000-0000-0000-0000-000000000001', 'service'),
  ('00000000-0000-0000-0000-000000000002', 'member');
insert into public.profiles values ('00000000-0000-0000-0000-000000000010', '00000000-0000-0000-0000-000000000002', 'details_reviewed');
insert into public.profile_verification_cases (id, profile_id, requested_by, document_type, status, updated_at) values
  ('00000000-0000-0000-0000-000000000100', '00000000-0000-0000-0000-000000000010', '00000000-0000-0000-0000-000000000002', 'identity', 'in_review', '2026-01-01Z'),
  ('00000000-0000-0000-0000-000000000101', '00000000-0000-0000-0000-000000000010', '00000000-0000-0000-0000-000000000002', 'identity', 'rejected', '2025-01-01Z');

grant select on public.app_users to service_role;
grant select, update on public.profiles, public.profile_verification_cases to service_role;
alter role service_role bypassrls;

begin;
set local role service_role;
do $$
declare
  staff uuid := '00000000-0000-0000-0000-000000000001';
  family uuid := '00000000-0000-0000-0000-000000000002';
  profile uuid := '00000000-0000-0000-0000-000000000010';
  review uuid := '00000000-0000-0000-0000-000000000100';
  next_version timestamptz;
  starting_version timestamptz := '2026-01-01Z';
begin
  if has_function_privilege('authenticated', 'public.save_desk_verification_decision(uuid,timestamptz,text,text,uuid)', 'execute') then
    raise exception 'Decision RPC must not be directly callable by members';
  end if;
  if exists (select from public.save_desk_verification_decision(review, starting_version, 'approved', null, family)) then
    raise exception 'Only Desk actors can save';
  end if;
  select version into next_version from public.save_desk_verification_decision(review, starting_version, 'approved', null, staff);
  if next_version is null or not exists (select from public.profiles where id = profile and trust_tier = 'identity_checked') then
    raise exception 'Case approval and badge must be saved together';
  end if;
  if exists (select from public.save_desk_verification_decision(review, starting_version, 'rejected', 'stale', staff)) then
    raise exception 'A stale version cannot overwrite a decision';
  end if;
  update public.profile_verification_cases set evidence_delete_after = now() where id = review;
  if not exists (select from public.lease_verification_evidence_cleanup() where case_id = review) then
    raise exception 'Closed evidence was not picked up';
  end if;
  if exists (select from public.lease_verification_evidence_cleanup() where case_id = review) then
    raise exception 'A leased case must not be processed again immediately';
  end if;
  update public.profile_verification_cases set evidence_cleanup_retry_at = now() - interval '1 minute' where id = review;
  if not exists (select from public.lease_verification_evidence_cleanup() where case_id = review) then
    raise exception 'A failed lease must be retryable';
  end if;
  perform public.save_desk_verification_decision(review, next_version, 'rejected', 'Reason', staff);
  if not exists (select from public.profiles where id = profile and trust_tier = 'details_reviewed') then
    raise exception 'Rejecting the only approval must update the badge';
  end if;
end;
$$;
rollback;
