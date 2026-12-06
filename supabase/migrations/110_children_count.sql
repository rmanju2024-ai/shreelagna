-- Own children count for divorced / widowed / awaiting-divorce profiles.
alter table public.profiles
  add column if not exists children_count smallint;

alter table public.profiles
  drop constraint if exists profiles_children_count_range;

alter table public.profiles
  add constraint profiles_children_count_range
  check (children_count is null or (children_count >= 0 and children_count <= 15));

comment on column public.profiles.children_count is
  'Number of children when marital status is divorced, widowed, or awaiting divorce.';
