alter table public.profiles
  add column if not exists hide_from_communities text[] not null default '{}',
  add column if not exists hide_from_cities text[] not null default '{}';
