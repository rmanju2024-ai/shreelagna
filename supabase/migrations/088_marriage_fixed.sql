alter table public.profiles
  add column if not exists marriage_partner_id uuid references public.profiles (id) on delete set null,
  add column if not exists marriage_note text,
  add column if not exists marriage_fixed_at timestamptz;
