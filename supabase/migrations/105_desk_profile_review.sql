begin;

create function public.save_desk_profile_status(
  p_profile_id uuid, p_version timestamptz, p_status text, p_note text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  saved public.profile_status;
begin
  if not public.is_staff()
    or p_status is null or p_status not in ('pending_review', 'draft', 'on_hold', 'active', 'hidden', 'married', 'banned')
  then return false; end if;

  update public.profiles p set
    status = p_status::public.profile_status,
    trust_review_note = coalesce(nullif(left(btrim(p_note), 500), ''), p.trust_review_note)
  where p.id = p_profile_id and p.updated_at = p_version
    and exists (
      select 1 from public.app_users owner
      where owner.id = p.created_by
        and (owner.role <> 'admin' or exists (select 1 from public.app_users actor where actor.id = auth.uid() and actor.role = 'admin'))
    )
  returning p.status into saved;
  if not found then return false; end if;
  if saved::text is distinct from p_status then
    raise exception 'Could not save Desk profile status';
  end if;

  if saved = 'active' then
    -- Release submitted media, but never silently override a rejection.
    update public.media m set status = 'approved', review_reason = null
    where m.profile_id = p_profile_id and m.status = 'pending';
  end if;
  return true;
end;
$$;

revoke all on function public.save_desk_profile_status(uuid, timestamptz, text, text) from public, anon, authenticated;
grant execute on function public.save_desk_profile_status(uuid, timestamptz, text, text) to authenticated;

commit;
