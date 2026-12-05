-- Migration 079 assigned legacy tickets by email, and the old INSERT policy
-- did not validate created_by. Neither source proves authenticated ownership.
-- Existing tickets and their legacy notes/resolution remain in Desk only.

-- Ticket staff policies rely on app_users.role. Ordinary API inserts/updates
-- must not be able to grant that role. Keep admin appointment/removal of
-- service staff and privileged maintenance writes working.
create or replace function public.guard_desk_staff_role()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user not in ('anon', 'authenticated') then return new; end if;

  if tg_op = 'INSERT' then
    if new.role = 'member' then return new; end if;
  elsif new.role is not distinct from old.role
    or (old.role <> 'admin' and new.role <> 'admin' and exists (
      select 1 from public.app_users u where u.id = auth.uid() and u.role = 'admin'
    )) then
    return new;
  end if;
  raise exception 'Role change is not allowed' using errcode = '42501';
end;
$$;

drop trigger if exists guard_desk_staff_role on public.app_users;
create trigger guard_desk_staff_role
  before insert or update of role on public.app_users
  for each row execute function public.guard_desk_staff_role();
revoke execute on function public.guard_desk_staff_role() from public, anon, authenticated;

alter table public.tickets
  add column if not exists owner_verified boolean not null default false;

create or replace function public.stamp_ticket_owner()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.owner_verified := (new.created_by = auth.uid()) is true;
  else
    if new.created_by is distinct from old.created_by
      and (new.created_by is not null or pg_trigger_depth() < 2) then
      raise exception 'Ticket ownership cannot be changed' using errcode = '23514';
    end if;
    -- Allow the FK's ON DELETE SET NULL to remove ownership, never to grant it.
    new.owner_verified := old.owner_verified and new.created_by is not null;
  end if;
  return new;
end;
$$;

drop trigger if exists stamp_ticket_owner on public.tickets;
create trigger stamp_ticket_owner
  before insert or update of created_by, owner_verified on public.tickets
  for each row execute function public.stamp_ticket_owner();

drop policy if exists tickets_insert on public.tickets;
create policy tickets_insert on public.tickets
  for insert to anon, authenticated
  with check (
    (honeypot is null or honeypot = '')
    and created_by is not distinct from auth.uid()
    and status = 'new'
    and assigned_to is null and due_at is null
    and resolution is null and resolved_at is null
  );
grant insert on public.tickets to anon, authenticated;
grant select, update on public.tickets to authenticated;

-- Members read a projected thread below, not the underlying ticket row.
-- Keep the existing staff SELECT/UPDATE policies and staff-only ticket_notes.
drop policy if exists tickets_own_select on public.tickets;

create table if not exists public.ticket_replies (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.tickets (id) on delete cascade,
  sender text not null check (sender in ('member', 'staff')),
  body text not null check (char_length(body) between 1 and 2000),
  created_by uuid references public.app_users (id) on delete set null,
  created_at timestamptz not null default clock_timestamp()
);

create index if not exists ticket_replies_ticket_idx
  on public.ticket_replies (ticket_id, created_at, id);

alter table public.ticket_replies enable row level security;
revoke all on public.ticket_replies from anon, authenticated;
grant select on public.ticket_replies to authenticated;

drop policy if exists ticket_replies_staff on public.ticket_replies;
create policy ticket_replies_staff on public.ticket_replies
  for select to authenticated using (public.is_staff());

create or replace function public.list_my_support_requests(p_include_replies boolean)
returns table (
  id uuid, created_at timestamptz, enquiry_type text, message text,
  status public.ticket_status, replies jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  select t.id, t.created_at, t.enquiry_type, t.message, t.status,
    case when p_include_replies then coalesce((
      select jsonb_agg(
        jsonb_build_object('id', r.id, 'created_at', r.created_at, 'sender', r.sender, 'body', r.body)
        order by r.created_at, r.id
      )
      from public.ticket_replies r where r.ticket_id = t.id
    ), '[]'::jsonb) else '[]'::jsonb end
  from public.tickets t
  where t.created_by = auth.uid() and t.owner_verified
  order by t.created_at desc, t.id desc;
$$;

create or replace function public.reply_to_my_support_request(p_ticket_id uuid, p_body text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_body text := nullif(btrim(p_body, E' \t\n\r'), '');
begin
  if v_actor is null or v_body is null or char_length(v_body) > 2000 then
    return false;
  end if;

  -- The staff writer takes the same lock, so closing and replying are serialized.
  perform 1 from public.tickets
  where id = p_ticket_id and created_by = v_actor and owner_verified
    and status is distinct from 'done'::public.ticket_status
  for update;
  if not found then return false; end if;

  insert into public.ticket_replies (ticket_id, sender, body, created_by)
    values (p_ticket_id, 'member', v_body, v_actor);
  return true;
end;
$$;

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

revoke execute on function public.stamp_ticket_owner() from public, anon, authenticated;
revoke execute on function public.list_my_support_requests(boolean) from public, anon, authenticated;
revoke execute on function public.reply_to_my_support_request(uuid, text) from public, anon, authenticated;
revoke execute on function public.save_desk_ticket_work(uuid, public.ticket_status, text, text) from public, anon, authenticated;
grant execute on function public.list_my_support_requests(boolean) to authenticated;
grant execute on function public.reply_to_my_support_request(uuid, text) to authenticated;
grant execute on function public.save_desk_ticket_work(uuid, public.ticket_status, text, text) to authenticated;
