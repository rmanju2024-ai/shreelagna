alter table public.profiles
  add column if not exists assigned_to uuid references public.app_users (id) on delete set null;

create index if not exists profiles_assigned_idx on public.profiles (assigned_to, status, created_at desc);
