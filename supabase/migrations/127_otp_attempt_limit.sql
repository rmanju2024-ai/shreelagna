-- Count wrong guesses per OTP so a code cannot be brute-forced.
alter table public.whatsapp_otps
  add column if not exists attempts integer not null default 0;
