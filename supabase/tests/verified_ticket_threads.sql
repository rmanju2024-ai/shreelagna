-- EMPTY disposable PostgreSQL database only.
-- psql -v ON_ERROR_STOP=1 -f supabase/tests/verified_ticket_threads.sql
create role anon;
create role authenticated;
create schema auth;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('fixture.uid', true), '')::uuid
$$;
grant usage on schema auth to anon, authenticated;
alter default privileges in schema public grant select, insert, update on tables to authenticated;
alter default privileges in schema public grant insert on tables to anon;

\ir ../migrations/001_init.sql
\ir ../migrations/006_profile_write_access.sql
\ir ../migrations/040_desk_tickets.sql
\ir ../migrations/042_ticket_resolution.sql
\ir ../migrations/043_ticket_notes.sql
\ir ../migrations/056_ticket_note_status.sql
\ir ../migrations/064_member_safety.sql
\ir ../migrations/068_verification_case_workflow.sql
\ir ../migrations/078_desk_ops_p0_p1.sql

create function public.fixture_id(n int) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid
$$;
insert into auth.users (id, email)
values (fixture_id(1), 'member@example.test'), (fixture_id(2), 'other@example.test'),
       (fixture_id(3), 'staff@example.test'), (fixture_id(4), 'admin@example.test');
update public.app_users set role = 'service' where id = fixture_id(3);
update public.app_users set role = 'admin' where id = fixture_id(4);
insert into public.tickets (id, name, email, message, resolution)
values (fixture_id(10), 'Legacy guest', 'member@example.test', 'Legacy ticket contents', 'Legacy archive');

\ir ../migrations/079_member_support_requests.sql
\ir ../migrations/095_verified_ticket_threads.sql
\ir ../migrations/106_desk_ticket_status_conflicts.sql

set role anon;
insert into public.tickets (id, name, email, message)
values (fixture_id(11), 'Guest', 'member@example.test', 'Guest ticket contents');
do $$
begin
  if has_function_privilege('public.list_my_support_requests(boolean)', 'execute') then
    raise exception 'Guests must not have access to the member ticket RPC';
  end if;
end
$$;

set role authenticated;
select set_config('fixture.uid', fixture_id(1)::text, false);
insert into public.tickets (id, name, email, message, created_by)
values (fixture_id(12), 'Member', 'other@example.test', 'Member ticket contents', fixture_id(1));
do $$
begin
  if (select count(*) from public.list_my_support_requests(true)) <> 1
    or not exists (select 1 from public.list_my_support_requests(true) where id = fixture_id(12))
    or exists (select 1 from public.tickets)
    or not public.reply_to_my_support_request(fixture_id(12), repeat('a', 1500)) then
    raise exception 'Expected the projected ticket and an authorized member reply';
  end if;

  begin
    insert into public.tickets (name, message, created_by)
    values ('Fixture', 'A synthetic ticket', fixture_id(2));
    raise exception 'Expected INSERT to require the authenticated owner';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.app_users set role = 'service' where id = fixture_id(1);
    raise exception 'Expected staff role changes to require admin authorization';
  exception when insufficient_privilege then null;
  end;
end
$$;

select set_config('fixture.uid', fixture_id(2)::text, false);
do $$
begin
  if exists (select 1 from public.list_my_support_requests(true))
    or public.reply_to_my_support_request(fixture_id(12), 'Denied by ownership')
    or public.save_desk_ticket_work(fixture_id(12), 'done', null, null) then
    raise exception 'Contact email and ordinary membership must not confer ownership or staff access';
  end if;
end
$$;

select set_config('fixture.uid', fixture_id(3)::text, false);
do $$
begin
  if (select count(*) from public.tickets) <> 3
    or not exists (select 1 from public.tickets where resolution = 'Legacy archive')
    or not public.save_desk_ticket_work(fixture_id(10), 'on_hold', 'Internal legacy follow-up', null)
    or public.save_desk_ticket_work(fixture_id(10), 'done', 'Must not be partially saved', 'Not deliverable') then
    raise exception 'Staff must retain legacy access without incorrectly publishing a reply';
  end if;
  if (select status from public.tickets where id = fixture_id(10)) <> 'on_hold'
    or (select count(*) from public.ticket_notes where ticket_id = fixture_id(10)) <> 1 then
    raise exception 'A rejected staff save must not partially change the ticket';
  end if;
  if public.save_desk_ticket_work_versioned(fixture_id(12), 'new', 'done', 'Private working note', repeat('b', 1500)) <> 'saved' then
    raise exception 'Expected to save a final reply and private note when closing a verified ticket';
  end if;
  if public.save_desk_ticket_work_versioned(fixture_id(12), 'new', 'on_hold', 'Stale private note', 'Stale public reply') <> 'stale'
    or (select status from public.tickets where id = fixture_id(12)) <> 'done'
    or exists (select from public.ticket_notes where ticket_id = fixture_id(12) and body = 'Stale private note') then
    raise exception 'A stale Desk tab must not overwrite a newer decision or publish its draft';
  end if;
  if not exists (select 1 from public.tickets where id = fixture_id(12) and status = 'done' and resolved_at is not null)
    or not exists (select 1 from public.ticket_notes where body = 'Private working note')
    or not exists (select 1 from public.ticket_replies where ticket_id = fixture_id(12) and sender = 'staff') then
    raise exception 'Expected the final reply, private note, and closed status to persist together';
  end if;
end
$$;

select set_config('fixture.uid', fixture_id(1)::text, false);
do $$
declare
  thread jsonb;
begin
  select replies into thread from public.list_my_support_requests(true) where id = fixture_id(12);
  if jsonb_array_length(thread) is distinct from 2
    or char_length(thread->0->>'body') is distinct from 1500
    or char_length(thread->1->>'body') is distinct from 1500
    or thread->1->>'sender' is distinct from 'staff'
    or thread->1 ? 'created_by'
    or exists (select 1 from public.ticket_notes)
    or exists (select 1 from public.ticket_replies)
    or public.reply_to_my_support_request(fixture_id(12), 'This ticket is now closed') then
    raise exception 'Expected full public history without private content or staff identity, and no new reply after closure';
  end if;
end
$$;

select set_config('fixture.uid', fixture_id(4)::text, false);
update public.app_users set role = 'service' where id = fixture_id(2);
update public.app_users set role = 'member' where id = fixture_id(2);
reset role;
delete from auth.users where id = fixture_id(1);
do $$
begin
  if not exists (select 1 from public.tickets where id = fixture_id(12) and created_by is null and not owner_verified) then
    raise exception 'Account deletion must clear access but preserve the staff ticket';
  end if;
end
$$;
