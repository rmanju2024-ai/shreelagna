-- Brides (vadhu) 18+, grooms (vara) 21+. Drafts may still omit date of birth.
alter table public.profiles drop constraint if exists profiles_age_adult;
alter table public.profiles
  add constraint profiles_age_adult
  check (
    date_of_birth is null
    or (
      profile_type = 'vara'
      and date_of_birth <= (current_date - interval '21 years')
    )
    or (
      profile_type is distinct from 'vara'
      and date_of_birth <= (current_date - interval '18 years')
    )
  );
