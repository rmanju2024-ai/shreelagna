-- Removes every account created by load_test_profiles.sql, with its profiles.
begin;
delete from public.profiles
where created_by in (select id from auth.users where raw_user_meta_data ->> 'load_test' = 'true');
delete from auth.users where raw_user_meta_data ->> 'load_test' = 'true';
commit;
