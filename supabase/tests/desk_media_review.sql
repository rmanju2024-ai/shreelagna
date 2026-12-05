-- Run against an empty disposable PostgreSQL database:
-- psql -v ON_ERROR_STOP=1 -f supabase/tests/desk_media_review.sql
create role anon;
create role authenticated;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('fixture.uid', true), '')::uuid
$$;
create function public.fixture_id(n int) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid
$$;

create type public.profile_status as enum ('draft', 'pending_review', 'active', 'on_hold', 'married', 'hidden', 'banned');
create type public.media_kind as enum ('photo', 'video', 'audio', 'horoscope');
create type public.media_status as enum ('pending', 'approved', 'rejected');
create table public.app_users (id uuid primary key, role text not null);
create table public.profiles (
  id uuid primary key, created_by uuid not null references public.app_users, status public.profile_status not null
);
create table public.media (
  id uuid primary key, profile_id uuid not null references public.profiles on delete cascade,
  kind public.media_kind not null, status public.media_status not null, review_reason text
);
create function public.is_staff() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.app_users where id = auth.uid() and role in ('admin', 'service'))
$$;

\ir ../migrations/103_desk_media_review.sql

begin;
insert into public.app_users (id, role) values (fixture_id(1), 'member'), (fixture_id(2), 'service'), (fixture_id(3), 'admin');
insert into public.profiles (id, created_by, status) values
  (fixture_id(11), fixture_id(1), 'active'), (fixture_id(12), fixture_id(1), 'active'),
  (fixture_id(13), fixture_id(1), 'banned'), (fixture_id(14), fixture_id(3), 'active'),
  (fixture_id(15), fixture_id(1), 'active');
insert into public.media (id, profile_id, kind, status, review_reason) values
  (fixture_id(21), fixture_id(11), 'photo', 'pending', null),
  (fixture_id(22), fixture_id(11), 'photo', 'approved', null),
  (fixture_id(23), fixture_id(11), 'video', 'pending', 'hold_intro'),
  (fixture_id(24), fixture_id(12), 'photo', 'pending', null),
  (fixture_id(25), fixture_id(12), 'photo', 'pending', null),
  (fixture_id(26), fixture_id(13), 'photo', 'pending', null),
  (fixture_id(27), fixture_id(14), 'photo', 'pending', null),
  (fixture_id(28), fixture_id(15), 'photo', 'pending', null),
  (fixture_id(29), fixture_id(12), 'photo', 'pending', null);

create function public.fixture_block_hold() returns trigger language plpgsql as $$
begin
  return null;
end;
$$;
create trigger fixture_block_hold before update on public.profiles
  for each row when (new.id = public.fixture_id(15)) execute function public.fixture_block_hold();

grant select on public.profiles, public.media to authenticated;
do $$
begin
  if has_function_privilege('anon', 'public.review_desk_media(uuid,text,text)', 'execute') then
    raise exception 'anonymous user may not execute review RPC';
  end if;
end;
$$;

set role authenticated;
select set_config('fixture.uid', fixture_id(1)::text, true);
do $$
begin
  if (select outcome from public.review_desk_media(fixture_id(21), 'approved', null)) is distinct from 'forbidden' then
    raise exception 'member may not review their media';
  end if;
end;
$$;

select set_config('fixture.uid', fixture_id(2)::text, true);
do $$
declare saved record;
begin
  if (select outcome from public.review_desk_media(fixture_id(21), 'pending', null)) is distinct from 'invalid'
    or (select outcome from public.review_desk_media(fixture_id(21), 'rejected', 'arbitrary')) is distinct from 'invalid'
    or (select outcome from public.review_desk_media(fixture_id(26), 'rejected', 'blur')) is distinct from 'profile_inactive'
    or (select outcome from public.review_desk_media(fixture_id(99), 'approved', null)) is distinct from 'not_found'
  then raise exception 'invalid, out-of-scope, and missing media must not be changed'; end if;

  select * into saved from public.review_desk_media(fixture_id(21), 'rejected', 'blur');
  if saved.outcome is distinct from 'applied' or saved.profile_held is distinct from false
    or saved.owner_id is distinct from fixture_id(1) or saved.media_kind is distinct from 'photo'
    or not exists (select from public.media where id = fixture_id(21) and status = 'rejected' and review_reason = 'blur')
    or not exists (select from public.profiles where id = fixture_id(11) and status = 'active')
  then raise exception 'rejection with another approved photo must keep the profile active'; end if;
  if (select outcome from public.review_desk_media(fixture_id(21), 'approved', null)) is distinct from 'not_pending' then
    raise exception 'a stale decision must not replace the first review';
  end if;

  select * into saved from public.review_desk_media(fixture_id(23), 'pending', null);
  if saved.outcome is distinct from 'applied'
    or not exists (select from public.media where id = fixture_id(23) and status = 'pending' and review_reason is null)
  then raise exception 'intro remains pending until approved or rejected'; end if;

  select * into saved from public.review_desk_media(fixture_id(24), 'rejected', 'blur');
  if saved.outcome is distinct from 'applied' or saved.profile_held is distinct from true
    or not exists (select from public.profiles where id = fixture_id(12) and status = 'on_hold')
    or not exists (select from public.media where id = fixture_id(24) and status = 'rejected')
  then raise exception 'reject and hold must commit together'; end if;

  select * into saved from public.review_desk_media(fixture_id(25), 'rejected', 'duplicate');
  if saved.outcome is distinct from 'applied' or saved.profile_held is distinct from false
    or not exists (select from public.media where id = fixture_id(25) and status = 'rejected' and review_reason = 'duplicate')
  then raise exception 'staff can reject remaining media without placing the same hold twice'; end if;

  select * into saved from public.review_desk_media(fixture_id(29), 'approved', null);
  if saved.outcome is distinct from 'applied' or saved.profile_held is distinct from false
    or not exists (select from public.profiles where id = fixture_id(12) and status = 'on_hold')
    or not exists (select from public.media where id = fixture_id(29) and status = 'approved')
  then raise exception 'staff can approve remaining media without lifting the hold'; end if;

  if (select outcome from public.review_desk_media(fixture_id(27), 'approved', null)) is distinct from 'applied' then
    raise exception 'the existing service media-review scope includes active profiles owned by an admin';
  end if;

  begin
    perform public.review_desk_media(fixture_id(28), 'rejected', 'blur');
    raise exception 'expected rejection to fail when the profile update touches no row';
  exception when raise_exception then
    if sqlerrm <> 'Could not place Desk Media profile on hold' then raise; end if;
  end;
  if not exists (select from public.media where id = fixture_id(28) and status = 'pending' and review_reason is null) then
    raise exception 'failed hold did not roll back the media update';
  end if;
end;
$$;
rollback;
