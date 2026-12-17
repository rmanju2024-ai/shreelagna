-- Members edit their own rows through the API, so table-wide UPDATE let them
-- write trust, review and quota fields directly. These triggers reject such
-- writes for member sessions. Staff and server (service role) writes still work.

create or replace function public.guard_profile_trust_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user not in ('anon', 'authenticated') or public.is_staff() then return new; end if;

  if tg_op = 'INSERT' then
    if new.status::text not in ('draft', 'pending_review')
      or new.phone_otp_verified_at is not null
      or new.trust_tier <> 'submitted' then
      raise exception 'Profile trust fields are managed by the server' using errcode = '42501';
    end if;
    return new;
  end if;

  if new.phone_otp_verified_at is distinct from old.phone_otp_verified_at
    or new.trust_tier is distinct from old.trust_tier
    or (new.status is distinct from old.status and new.status::text = 'active')
    or (old.status::text = 'banned' and new.status is distinct from old.status) then
    raise exception 'Profile trust fields are managed by the server' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists guard_profile_trust_fields on public.profiles;
create trigger guard_profile_trust_fields
  before insert or update on public.profiles
  for each row execute function public.guard_profile_trust_fields();
revoke execute on function public.guard_profile_trust_fields() from public, anon, authenticated;

create or replace function public.guard_app_user_quota_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user not in ('anon', 'authenticated') or public.is_staff() then return new; end if;

  if tg_op = 'INSERT' then
    if new.interest_bonus <> 0 then
      raise exception 'Account quota fields are managed by the server' using errcode = '42501';
    end if;
    return new;
  end if;

  if new.interest_bonus is distinct from old.interest_bonus
    or new.welcome_days is distinct from old.welcome_days
    or new.welcome_started_at is distinct from old.welcome_started_at then
    raise exception 'Account quota fields are managed by the server' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists guard_app_user_quota_fields on public.app_users;
create trigger guard_app_user_quota_fields
  before insert or update on public.app_users
  for each row execute function public.guard_app_user_quota_fields();
revoke execute on function public.guard_app_user_quota_fields() from public, anon, authenticated;
