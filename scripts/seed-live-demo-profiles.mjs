import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";

function env(name) {
  const line = readFileSync(".env.local", "utf8").split(/\r?\n/).find((item) => item.startsWith(`${name}=`));
  return line?.slice(name.length + 1).trim();
}

const url = env("NEXT_PUBLIC_SUPABASE_URL");
const key = env("SUPABASE_SERVICE_ROLE_KEY");
if (!url || !key) throw new Error("Missing Supabase service-role configuration.");
const supabase = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });

const HINDU = "742f3f7d-317d-4682-bdeb-1ce3d0f746a3";
const COMMUNITIES = [
  "98cab3f1-ef3d-4ec6-bd0d-39f9923b70d2", // Vokkaliga
  "31d8bd4c-360e-4e6a-8cb7-b5f60a63458b", // Lingayat
  "7c816e15-c5a5-4879-a37c-7132b50efa90", // Reddy
  "67b68602-4836-41c1-a640-e6f2090eae4d", // Nair
];
const CITIES = ["Bengaluru", "Mysuru", "Mangaluru", "Hubballi"];

const batches = [
  {
    batch: "demo-2026",
    type: "vadhu",
    names: ["Aaradhya", "Diya", "Kavya", "Meera", "Nandini", "Pranavi", "Riya", "Saanvi", "Tanvi", "Vaishnavi"],
    occupations: ["Teacher", "Accountant", "Designer", "Software professional"],
    heightBase: 158,
  },
  {
    batch: "demo-2026-groom",
    type: "vara",
    names: ["Aditya", "Rohan", "Karthik", "Nikhil", "Suresh", "Vikram", "Arjun", "Manoj", "Prakash", "Harish"],
    occupations: ["Software professional", "Doctor", "Engineer", "Bank employee"],
    heightBase: 170,
  },
];

async function ensureProfile({ batch, type, names, occupations, heightBase }, index, name) {
  const email = `${batch}-${index + 1}@example.invalid`;
  const { data: existing } = await supabase.auth.admin.listUsers({ page: 1, perPage: 1000 });
  const known = existing?.users.find((user) => user.email === email);
  let userId = known?.id;
  if (!userId) {
    const { data, error } = await supabase.auth.admin.createUser({
      email,
      email_confirm: true,
      user_metadata: { full_name: `Demo ${name}`, demo_seed: batch },
    });
    if (error || !data.user) throw error ?? new Error(`Could not create ${email}`);
    userId = data.user.id;
  }

  const { data: existingProfiles, error: existsError } = await supabase
    .from("profiles")
    .select("id")
    .eq("created_by", userId)
    .limit(1);
  if (existsError) throw existsError;
  if (existingProfiles?.length) return { email, created: false };

  const year = 1990 + (index % 8);
  const month = String((index % 9) + 1).padStart(2, "0");
  const { data: profile, error } = await supabase
    .from("profiles")
    .insert({
      created_by: userId,
      creator_relationship: "self",
      profile_type: type,
      status: "active",
      is_complete: true,
      subject_full_name: `Demo ${name}`,
      date_of_birth: `${year}-${month}-15`,
      mother_tongue: "Kannada",
      height_cm: heightBase + (index % 10),
      marital_status: "Never married",
      diet: index % 2 ? "Vegetarian" : "Eggetarian",
      religion_id: HINDU,
      community_id: COMMUNITIES[index % COMMUNITIES.length],
      current_country: "India",
      current_state: "Karnataka",
      current_city: CITIES[index % CITIES.length],
      native_country: "India",
      native_state: "Karnataka",
      citizenship: "Indian",
      qualification: type === "vara" ? ["B.E. / B.Tech", "MBA", "MBBS", "M.Tech"][index % 4] : "Bachelor's degree",
      occupation: occupations[index % occupations.length],
      employed_in: "Private",
      income_band: type === "vara" ? "₹8–12 lakh" : "₹3–5 LPA",
      about: `Demo ${type === "vara" ? "groom" : "bride"} profile for Marriage Connect layout and Discover testing only. Not a real member. Batch: ${batch}.`,
      pref_age_min: type === "vara" ? 22 : 25,
      pref_age_max: type === "vara" ? 32 : 35,
      hide_from_communities: [],
      hide_from_cities: [],
      phone_otp_verified_at: new Date().toISOString(),
    })
    .select("id")
    .single();
  if (error || !profile) throw error ?? new Error(`Could not insert Demo ${name}`);
  const { error: activeError } = await supabase
    .from("app_users")
    .update({ active_profile_id: profile.id })
    .eq("id", userId);
  if (activeError) throw activeError;
  return { email, created: true };
}

let created = 0;
let ensured = 0;
for (const batch of batches) {
  for (const [index, name] of batch.names.entries()) {
    const result = await ensureProfile(batch, index, name);
    ensured += 1;
    if (result.created) created += 1;
  }
}

const { data: counts } = await supabase.from("profiles").select("profile_type, status");
const summary = {};
for (const row of counts ?? []) {
  const key = `${row.profile_type}|${row.status}`;
  summary[key] = (summary[key] || 0) + 1;
}
console.log(`Ensured ${ensured} demo profiles (${created} newly created).`);
console.log("Live profile counts:", summary);
