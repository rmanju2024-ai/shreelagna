begin;

-- Continue reviewing pending uploads on held profiles without lifting the hold.
-- Serialize reviews of one profile so the approved-photo check and any new hold
-- apply to the same album state.
create function public.review_desk_media(p_media_id uuid, p_decision text, p_reason text)
returns table (
  outcome text, profile_id uuid, owner_id uuid, media_kind text, profile_held boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_profile uuid;
  profile_owner uuid;
  current_profile_status public.profile_status;
  target_kind public.media_kind;
  current_media_status public.media_status;
  saved_media_status public.media_status;
  saved_reason text;
  saved_profile_status public.profile_status;
  desired_reason text;
begin
  if not public.is_staff() then
    outcome := 'forbidden'; return next; return;
  end if;
  if p_media_id is null or p_decision is null or p_decision not in ('approved', 'rejected', 'pending')
    or (p_decision = 'rejected' and (
      p_reason is null or p_reason not in ('blur', 'wrong_person', 'inappropriate', 'duplicate', 'hold_intro', 'other')
    ))
  then
    outcome := 'invalid'; return next; return;
  end if;

  select m.profile_id into target_profile from public.media m where m.id = p_media_id;
  if not found then
    outcome := 'not_found'; return next; return;
  end if;

  select p.created_by, p.status into profile_owner, current_profile_status
  from public.profiles p where p.id = target_profile for no key update;
  if not found then
    outcome := 'not_found'; return next; return;
  end if;

  select m.kind, m.status into target_kind, current_media_status
  from public.media m where m.id = p_media_id and m.profile_id = target_profile for no key update;
  if not found then
    outcome := 'not_found'; return next; return;
  end if;
  if current_media_status <> 'pending' then
    outcome := 'not_pending'; return next; return;
  end if;
  if current_profile_status not in ('active', 'on_hold') then
    outcome := 'profile_inactive'; return next; return;
  end if;
  if p_decision = 'pending' and target_kind = 'photo' then
    outcome := 'invalid'; return next; return;
  end if;

  desired_reason := case when p_decision = 'rejected' then p_reason end;
  update public.media m set status = p_decision::public.media_status, review_reason = desired_reason
  where m.id = p_media_id and m.profile_id = target_profile and m.status = 'pending'
  returning m.status, m.review_reason into saved_media_status, saved_reason;
  if not found or saved_media_status::text is distinct from p_decision or saved_reason is distinct from desired_reason then
    raise exception 'Could not save Desk Media decision';
  end if;

  profile_held := false;
  if current_profile_status = 'active' and p_decision = 'rejected' and target_kind = 'photo' and not exists (
    select 1 from public.media m
    where m.profile_id = target_profile and m.kind = 'photo' and m.status = 'approved'
  ) then
    update public.profiles p set status = 'on_hold'
    where p.id = target_profile and p.status = 'active'
    returning p.status into saved_profile_status;
    if not found or saved_profile_status is distinct from 'on_hold'::public.profile_status then
      raise exception 'Could not place Desk Media profile on hold';
    end if;
    profile_held := true;
  end if;

  outcome := 'applied';
  profile_id := target_profile;
  owner_id := profile_owner;
  media_kind := target_kind::text;
  return next;
end;
$$;

revoke all on function public.review_desk_media(uuid, text, text) from public, anon, authenticated;
grant execute on function public.review_desk_media(uuid, text, text) to authenticated;

commit;
