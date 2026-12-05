-- Run against an empty disposable PostgreSQL database:
-- psql -v ON_ERROR_STOP=1 -f supabase/tests/desk_plan_writes.sql
create role anon;
create role authenticated;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('fixture.uid', true), '')::uuid
$$;
create function public.fixture_id(n int) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid
$$;
create table public.app_users (id uuid primary key, role text not null, welcome_days int);
create table public.profiles (
  id uuid primary key, created_by uuid not null references public.app_users,
  member_code text unique not null, created_at timestamptz not null default now()
);
create function public.is_staff() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.app_users where id = auth.uid() and role in ('admin', 'service'))
$$;
create function public.is_admin() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.app_users where id = auth.uid() and role = 'admin')
$$;
create function public.owns_profile(p uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = p and created_by = auth.uid())
$$;

\ir ../migrations/046_membership.sql
\ir ../migrations/047_plan_admin.sql
alter table public.member_plans add column interest_limit int not null default 80;
\ir ../migrations/073_plus5_addon_bonus.sql
\ir ../migrations/082_membership_per_profile.sql
\ir ../migrations/099_membership_request_profile_ownership.sql
\ir ../migrations/101_desk_plan_writes.sql

begin;
insert into public.app_users (id, role) values
  (fixture_id(1), 'member'), (fixture_id(2), 'service'), (fixture_id(3), 'admin');
insert into public.profiles (id, created_by, member_code) values
  (fixture_id(11), fixture_id(1), 'MC-IN-F-11'),
  (fixture_id(12), fixture_id(1), 'MC-IN-M-12'),
  (fixture_id(13), fixture_id(3), 'MC-IN-F-13');
insert into public.memberships (id, user_id, profile_id, plan_code, source, status, ends_at) values
  (fixture_id(21), fixture_id(1), fixture_id(11), 'silver', 'request', 'active', '2030-01-31 12:00Z'),
  (fixture_id(22), fixture_id(1), fixture_id(12), 'silver', 'request', 'active', '2030-01-31 12:00Z'),
  (fixture_id(31), fixture_id(1), fixture_id(11), 'gold', 'request', 'pending', null),
  (fixture_id(32), fixture_id(1), fixture_id(12), 'plus5', 'request', 'pending', null);

grant usage on schema auth to authenticated;
grant select, update on public.memberships to authenticated;
grant select on public.member_plans to authenticated;

do $$
begin
  if has_function_privilege('anon', 'public.write_desk_membership(text,uuid,text,uuid,text,text,integer)', 'execute') then
    raise exception 'anonymous user may not execute membership RPC';
  end if;
end;
$$;

set role authenticated;
select set_config('fixture.uid', fixture_id(1)::text, true);
do $$
begin
  if (select outcome from write_desk_membership('confirm', fixture_id(31), 'gold', fixture_id(11)))
     is distinct from 'forbidden' then
    raise exception 'member may not confirm their own request';
  end if;
  update public.memberships set plan_code = 'platinum' where id = fixture_id(31);
  if not found then raise exception 'member could not revise their pending request'; end if;
end;
$$;

select set_config('fixture.uid', fixture_id(2)::text, true);
do $$
declare saved record;
begin
  if (select outcome from write_desk_membership('confirm', fixture_id(31), 'gold', fixture_id(11)))
     is distinct from 'request_changed' then
    raise exception 'stale confirmation must reject updated plan';
  end if;
  if (select outcome from write_desk_membership('confirm', fixture_id(31), 'platinum', fixture_id(12)))
     is distinct from 'request_changed' then
    raise exception 'stale confirmation must reject a different profile';
  end if;
  if not exists (select from memberships where id = fixture_id(21) and status = 'active') then
    raise exception 'stale confirmation changed coverage';
  end if;

  select * into saved from write_desk_membership('confirm', fixture_id(31), 'platinum', fixture_id(11));
  if saved.outcome is distinct from 'applied' or saved.notice_ends_at is null or not exists (
    select from memberships where id = fixture_id(31) and status = 'active'
      and activated_by = fixture_id(2) and ends_at = saved.notice_ends_at
  ) then raise exception 'confirmed plan and notification do not reflect the committed row'; end if;
  if (select outcome from write_desk_membership('confirm', fixture_id(31), 'platinum', fixture_id(11)))
    is distinct from 'not_pending' then raise exception 'duplicate confirmation was not rejected'; end if;
  if not exists (select from memberships where id = fixture_id(21) and status = 'cancelled')
     or not exists (select from memberships where id = fixture_id(22) and status = 'active') then
    raise exception 'confirm must only replace the target profile''s active plan';
  end if;

  select * into saved from write_desk_membership('confirm', fixture_id(32), 'plus5', fixture_id(12));
  if saved.outcome is distinct from 'applied' or saved.notice_ends_at is not null then
    raise exception 'confirmed add-on must not send a plan notice';
  end if;
  if (select outcome from write_desk_membership('confirm', fixture_id(32), 'plus5', fixture_id(12)))
    is distinct from 'not_pending' then raise exception 'duplicate add-on confirmation was not rejected'; end if;

  select * into saved from write_desk_membership('grant', fixture_id(41), 'plus5', p_member_code => 'MC-IN-F-11');
  if saved.outcome is distinct from 'applied' or saved.notice_ends_at is null then
    raise exception 'granted add-on must retain its plan notice';
  end if;
  select * into saved from write_desk_membership('grant', fixture_id(41), 'plus5', p_member_code => 'MC-IN-F-11');
  if saved.outcome is distinct from 'already_granted' or saved.notice_ends_at is not null then
    raise exception 'grant replay must not reissue the effect or notice';
  end if;
  if (select outcome from write_desk_membership('grant', fixture_id(42), 'silver', p_member_code => 'MC-IN-F-13'))
    is distinct from 'admin_account' then raise exception 'must not grant to an admin profile'; end if;
  if write_desk_plan_catalog('add', '{"code":"pearl","name":"Pearl"}') is distinct from 'forbidden' then
    raise exception 'service account may not change catalog';
  end if;
end;
$$;

reset role;
do $$
begin
  if (select interest_bonus from app_users where id = fixture_id(1)) <> 10 then
    raise exception 'distinct add-on requests must add five each, regardless of profile, and not twice on replay';
  end if;
  if (select count(*) from memberships where user_id = fixture_id(1) and status = 'active') <> 2 then
    raise exception 'Five More must not replace profile coverage';
  end if;
end;
$$;

-- A write failure after cancellation or increment must roll back earlier writes.
insert into memberships (id, user_id, profile_id, plan_code, source, status)
values (fixture_id(33), fixture_id(1), fixture_id(11), 'silver', 'request', 'pending');
alter table memberships add constraint fixture_reject_grant check (source <> 'grant' or id = fixture_id(41));
select set_config('fixture.uid', fixture_id(2)::text, true);
do $$
begin
  begin
    perform write_desk_membership('grant', fixture_id(43), 'gold', p_member_code => 'MC-IN-F-11');
    raise exception 'fixture must reject the new activation';
  exception when check_violation then null;
  end;
  begin
    perform write_desk_membership('grant', fixture_id(44), 'plus5', p_member_code => 'MC-IN-F-11');
    raise exception 'fixture must reject the new add-on';
  exception when check_violation then null;
  end;
  if not exists (select from memberships where id = fixture_id(31) and status = 'active')
     or not exists (select from memberships where id = fixture_id(33) and status = 'pending')
     or (select interest_bonus from app_users where id = fixture_id(1)) <> 10 then
    raise exception 'failed grant did not roll back cancellation and bonus writes';
  end if;
end;
$$;
alter table memberships drop constraint fixture_reject_grant;

do $$
begin
  if (select outcome from write_desk_membership('grant', fixture_id(43), 'gold', p_member_code => 'MC-IN-F-11'))
    is distinct from 'applied' then raise exception 'normal grant did not apply'; end if;
  if not exists (select from memberships where id = fixture_id(33) and status = 'cancelled')
    or not exists (select from memberships where id = fixture_id(22) and status = 'active') then
    raise exception 'normal grant must supersede pending coverage only for the target profile';
  end if;
  if (select outcome from write_desk_membership('extend', fixture_id(22), p_months => 1))
    is distinct from 'applied' then raise exception 'extension did not apply'; end if;
  if not exists (select from memberships where id = fixture_id(22) and ends_at = '2030-03-03 12:00Z') then
    raise exception 'extension must preserve UTC month arithmetic';
  end if;
  if (select outcome from write_desk_membership('refund', fixture_id(22), p_note => 'UPI refund'))
    is distinct from 'applied' then raise exception 'refund did not cancel membership'; end if;
  if (select outcome from write_desk_membership('invoice_note', fixture_id(22), p_note => 'stale'))
    is distinct from 'not_active' then raise exception 'stale money form must not report success'; end if;

  insert into memberships (id, user_id, plan_code, source, status)
  values (fixture_id(34), fixture_id(1), 'platinum', 'request', 'pending');
  if (select outcome from write_desk_membership('confirm', fixture_id(34), 'platinum')) is distinct from 'applied' then
    raise exception 'legacy account-level request should still confirm';
  end if;
  if (select count(*) from memberships where user_id = fixture_id(1) and status = 'active') <> 1
    or not exists (select from memberships where id = fixture_id(34) and status = 'active' and profile_id is null) then
    raise exception 'legacy activation must preserve account-wide replacement';
  end if;
end;
$$;

set role authenticated;
select set_config('fixture.uid', fixture_id(3)::text, true);
do $$
declare card jsonb := '{"code":"pearl","name":"Pearl","tagline":"","months":3,"price_inr":400,"featured":true,"for_sale":true,"sort_order":5,"interest_limit":50,"perks":[]}';
begin
  if write_desk_plan_catalog('save', card) is distinct from 'not_found' then
    raise exception 'missing save incorrectly succeeded';
  end if;
  if write_desk_plan_catalog('add', card || '{"code":"gold"}') is distinct from 'duplicate' then
    raise exception 'duplicate add incorrectly succeeded';
  end if;
  if not exists (select from member_plans where code = 'gold' and featured) then
    raise exception 'failed catalog writes cleared the recommendation';
  end if;
  if write_desk_plan_catalog('add', card) is distinct from 'applied' then raise exception 'catalog add failed'; end if;
  if (select count(*) from member_plans where featured) <> 1
    or not exists (select from member_plans where code = 'pearl' and featured) then
    raise exception 'successful save must set only one featured plan';
  end if;
end;
$$;
rollback;
