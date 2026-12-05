begin;

-- A status change must be based on the status seen by the operator. Independent
-- notes and replies still use the existing transactional writer.
create function public.save_desk_ticket_work_versioned(
  p_ticket_id uuid, p_expected_status public.ticket_status, p_status public.ticket_status,
  p_note text, p_reply text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_status public.ticket_status;
begin
  if auth.uid() is null or not public.is_staff() then return 'failed'; end if;
  if p_status is not null then
    select coalesce(t.status, 'new'::public.ticket_status) into current_status
    from public.tickets t where t.id = p_ticket_id for update;
    if not found or current_status is distinct from p_expected_status then return 'stale'; end if;
  end if;
  if public.save_desk_ticket_work(p_ticket_id, p_status, p_note, p_reply) then
    return 'saved';
  end if;
  return 'failed';
end;
$$;

revoke all on function public.save_desk_ticket_work_versioned(uuid, public.ticket_status, public.ticket_status, text, text) from public, anon, authenticated;
grant execute on function public.save_desk_ticket_work_versioned(uuid, public.ticket_status, public.ticket_status, text, text) to authenticated;

commit;
