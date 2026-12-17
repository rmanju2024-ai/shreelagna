-- Load-test seed: realistic-looking members WITHOUT photos. Run in the Supabase SQL editor (postgres role).
-- Each run adds `cnt` members (try 100 first). Change `first_i` for every next run (1, 10001, 20001, ...) so emails and mobiles stay unique.
-- Every seeded account is tagged raw_user_meta_data.load_test = true; remove them with load_test_cleanup.sql.
-- WARNING: profiles are 'active', so real members will see them in Discover. Prefer a staging project, or clean up right after testing.
-- Interest-email alerts are switched off for seeded accounts. All mobile numbers are made up.
do $$
declare
  first_i int := 1;
  cnt int := 100;  -- start small; then raise to 10000 per run
  hindu uuid := (select id from public.religions where slug = 'hindu');
  comms uuid[] := array(select id from public.communities where religion_id = (select id from public.religions where slug = 'hindu'));
  women text[] := array['Ananya','Divya','Kavya','Meghana','Pooja','Shruthi','Swathi','Deepika','Harini','Lakshmi','Nandini','Priya','Rashmi','Sneha','Spoorthi','Varsha','Bhavana','Chaitra','Keerthi','Pavithra','Anusha','Sowmya','Supriya','Tejaswini','Yamini'];
  men text[] := array['Arjun','Karthik','Rahul','Suresh','Vikram','Naveen','Pradeep','Ramesh','Sandeep','Santosh','Shashank','Varun','Vinay','Harsha','Manjunath','Mahesh','Nikhil','Prashanth','Rakesh','Srinivas','Abhishek','Darshan','Girish','Kiran','Lokesh'];
  geo text[] := array[
    'Karnataka|Bengaluru|Kannada','Karnataka|Bengaluru|Kannada','Karnataka|Bengaluru|Kannada','Karnataka|Bengaluru|Kannada',
    'Karnataka|Mysuru|Kannada','Karnataka|Mysuru|Kannada','Karnataka|Mangaluru|Kannada','Karnataka|Hubballi|Kannada',
    'Karnataka|Belagavi|Kannada','Karnataka|Shivamogga|Kannada','Karnataka|Tumakuru|Kannada','Karnataka|Davanagere|Kannada',
    'Karnataka|Ballari|Kannada','Karnataka|Udupi|Kannada',
    'Telangana|Hyderabad|Telugu','Andhra Pradesh|Visakhapatnam|Telugu','Andhra Pradesh|Vijayawada|Telugu','Andhra Pradesh|Tirupati|Telugu',
    'Tamil Nadu|Chennai|Tamil','Tamil Nadu|Coimbatore|Tamil','Tamil Nadu|Madurai|Tamil',
    'Kerala|Kochi|Malayalam','Kerala|Thiruvananthapuram|Malayalam','Maharashtra|Pune|Marathi','Maharashtra|Mumbai|Marathi'];
  sur_kn text[] := array['Gowda','Shetty','Hegde','Naik','Patil','Kulkarni','Bhat','Rao','Reddy','Murthy','Kumar','Acharya'];
  sur_te text[] := array['Reddy','Naidu','Rao','Varma','Chowdary','Sharma','Raju'];
  sur_ta text[] := array['Iyer','Iyengar','Pillai','Nadar','Subramanian','Krishnan','Ramasamy'];
  sur_ml text[] := array['Nair','Menon','Pillai','Kurup','Nambiar'];
  sur_mr text[] := array['Joshi','Deshpande','Patil','Kulkarni','Jadhav','Pawar'];
  domains text[] := array['gmail.com','gmail.com','gmail.com','gmail.com','gmail.com','gmail.com','gmail.com','yahoo.co.in','outlook.com','hotmail.com','rediffmail.com'];
  quals_m text[] := array['B.E. / B.Tech','B.E. / B.Tech','M.Tech','MBA','MBBS','B.Com','M.Sc','CA'];
  quals_f text[] := array['B.E. / B.Tech','B.E. / B.Tech','MBA','B.Com','M.Sc','BDS','M.Tech','Bachelor''s degree'];
  jobs text[] := array['Software professional','Software professional','Software professional','Engineer','Doctor','Teacher','Accountant','Bank employee','Designer','Business owner','Government employee','Consultant'];
  incomes text[] := array['₹3–5 LPA','₹5–8 LPA','₹8–12 LPA','₹12–20 LPA','₹20+ LPA'];
  diets text[] := array['Vegetarian','Vegetarian','Eggetarian','Non-vegetarian'];
begin
  create temp table _seed on commit drop as
  select
    i,
    gen_random_uuid() as uid,
    (random() < 0.5) as female,
    g.pick as geo_pick,
    random() as r1, random() as r2, random() as r3, random() as r4, random() as r5
  from generate_series(first_i, first_i + cnt - 1) i
  cross join lateral (select geo[1 + floor(random() * array_length(geo, 1))::int] as pick) g;

  create temp table _seed2 on commit drop as
  select
    s.*,
    case when s.female then women[1 + floor(s.r1 * array_length(women, 1))::int]
         else men[1 + floor(s.r1 * array_length(men, 1))::int] end as first_name,
    case split_part(s.geo_pick, '|', 3)
      when 'Kannada'   then sur_kn[1 + floor(s.r2 * array_length(sur_kn, 1))::int]
      when 'Telugu'    then sur_te[1 + floor(s.r2 * array_length(sur_te, 1))::int]
      when 'Tamil'     then sur_ta[1 + floor(s.r2 * array_length(sur_ta, 1))::int]
      when 'Malayalam' then sur_ml[1 + floor(s.r2 * array_length(sur_ml, 1))::int]
      else sur_mr[1 + floor(s.r2 * array_length(sur_mr, 1))::int] end as last_name
  from _seed s;

  insert into auth.users (
    id, instance_id, aud, role, email, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  )
  select
    uid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
    lower(first_name || '.' || last_name || i) || '@' || domains[1 + floor(r3 * array_length(domains, 1))::int],
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object('full_name', first_name || ' ' || last_name, 'load_test', true),
    now() - (r4 * interval '300 days'), now()
  from _seed2;

  update public.app_users
  set notify_interest_email = false
  where id in (select uid from _seed2);

  insert into public.profiles (
    created_by, creator_relationship, profile_type, status, is_complete,
    subject_full_name, date_of_birth, mother_tongue, height_cm, marital_status, physical_status,
    diet, smoke_drink, native_state, native_district, native_country,
    current_city, current_state, current_country, citizenship, willing_to_relocate,
    qualification, occupation, employed_in, income_band,
    religion_id, community_id, family_type, about, subject_mobile, phone_otp_verified_at,
    pref_age_min, pref_age_max, created_at, updated_at
  )
  select
    uid, 'self',
    (case when female then 'vadhu' else 'vara' end)::public.profile_type,
    'active', true,
    first_name || ' ' || last_name,
    (current_date - ((22 * 365) + floor(r5 * 16 * 365))::int),
    split_part(geo_pick, '|', 3),
    (case when female then 150 + floor(r1 * 22) else 163 + floor(r1 * 27) end)::int,
    'Never married', 'Normal',
    diets[1 + floor(r2 * array_length(diets, 1))::int],
    'No',
    split_part(geo_pick, '|', 1), split_part(geo_pick, '|', 2), 'India',
    split_part(geo_pick, '|', 2), split_part(geo_pick, '|', 1), 'India', 'Indian', (r3 < 0.6),
    case when female then quals_f[1 + floor(r4 * array_length(quals_f, 1))::int]
         else quals_m[1 + floor(r4 * array_length(quals_m, 1))::int] end,
    jobs[1 + floor(r5 * array_length(jobs, 1))::int],
    case when r2 < 0.8 then 'Private' else 'Government' end,
    incomes[1 + floor(r3 * array_length(incomes, 1))::int],
    hindu,
    case when array_length(comms, 1) > 0 then comms[1 + floor(r4 * array_length(comms, 1))::int] end,
    case when r1 < 0.5 then 'Nuclear' else 'Joint' end,
    'Working in ' || split_part(geo_pick, '|', 2) || '. Looking for a caring, family-oriented partner.',
    (6000000000 + i::bigint * 30011)::text,
    now(),
    case when female then 24 else 25 end, case when female then 34 else 33 end,
    now() - (r5 * interval '300 days'), now() - (r1 * interval '30 days')
  from _seed2;

  update public.app_users a
  set active_profile_id = p.id
  from public.profiles p
  where p.created_by = a.id and a.id in (select uid from _seed2);
end $$;
