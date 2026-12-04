create table if not exists public.safety_notes (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.safety_reports (id) on delete cascade,
  body text not null,
  created_by uuid references public.app_users (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint safety_notes_body_len check (char_length(body) between 1 and 2000)
);

create index if not exists safety_notes_report_idx on public.safety_notes (report_id, created_at);

alter table public.safety_notes enable row level security;

drop policy if exists safety_notes_staff on public.safety_notes;
create policy safety_notes_staff on public.safety_notes
  for all using (public.is_staff())
  with check (public.is_staff());

grant select, insert on public.safety_notes to authenticated;
