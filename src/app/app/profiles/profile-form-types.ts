export type ProfileFormValues = {
  id?: string;
  creator_relationship?: string;
  profile_type?: string;
  subject_full_name?: string;
  surname?: string | null;
  date_of_birth?: string;
  birth_time?: string | null;
  mother_tongue?: string | null;
  height_cm?: number | null;
  marital_status?: string | null;
  children_count?: number | null;
  diet?: string | null;
  native_country?: string | null;
  native_state?: string | null;
  native_city?: string | null;
  current_city?: string | null;
  current_state?: string | null;
  qualification?: string | null;
  occupation?: string | null;
  employed_in?: string | null;
  income_band?: string | null;
  employer_name?: string | null;
  settle_abroad?: string | null;
  future_ambition?: string | null;
  family_type?: string | null;
  birth_city?: string | null;
  college_name?: string | null;
  hobbies?: string | null;
  brothers_count?: number | null;
  brothers_married_count?: number | null;
  sisters_count?: number | null;
  sisters_married_count?: number | null;
  father_name?: string | null;
  father_occupation?: string | null;
  mother_name?: string | null;
  mother_occupation?: string | null;
  siblings_note?: string | null;
  family_status?: string | null;
  family_location?: string | null;
  physical_status?: string | null;
  health_notes?: string | null;
  sub_community?: string | null;
  blood_group?: string | null;
  grew_up_in?: string | null;
  living_arrangement?: string | null;
  gotra?: string | null;
  rashi?: string | null;
  lagna?: string | null;
  nakshatra?: string | null;
  nakshatra_pada?: string | null;
  gana?: string | null;
  yoni_animal?: string | null;
  manglik?: string | null;
  citizenship?: string | null;
  pin_code?: string | null;
  current_country?: string | null;
  hobby_list?: string[] | null;
  pref_age_min?: number | null;
  pref_age_max?: number | null;
  pref_marital?: string | string[] | null;
  pref_maritals?: string[] | null;
  pref_education?: string | string[] | null;
  pref_educations?: string[] | null;
  pref_occupation?: string | string[] | null;
  pref_occupations?: string[] | null;
  pref_country?: string | string[] | null;
  pref_countries?: string[] | null;
  pref_notes?: string | null;
  known_languages?: string[] | null;
  pref_tongues?: string[] | null;
  pref_religions?: string[] | null;
  pref_communities?: string[] | null;
  pref_state?: string | string[] | null;
  pref_states?: string[] | null;
  pref_cities?: string[] | null;
  pref_height_min?: number | null;
  pref_height_max?: number | null;
  pref_diets?: string[] | null;
  pref_incomes?: string[] | null;
  pref_employed?: string[] | null;
  pref_managed?: string[] | null;
  pref_gothra?: string[] | null;
  pref_horoscope?: string | null;
  about?: string | null;
  religion_id?: string | null;
  community_id?: string | null;
  prefer_not_community?: boolean;
  subject_mobile?: string | null;
  phone_otp_verified_at?: string | null;
  member_code?: string | null;
};

const FORM_VALUE_KEYS = [
  "id",
  "creator_relationship",
  "profile_type",
  "subject_full_name",
  "surname",
  "date_of_birth",
  "birth_time",
  "mother_tongue",
  "height_cm",
  "marital_status",
  "children_count",
  "diet",
  "native_country",
  "native_state",
  "native_city",
  "current_city",
  "current_state",
  "qualification",
  "occupation",
  "employed_in",
  "income_band",
  "employer_name",
  "settle_abroad",
  "future_ambition",
  "family_type",
  "birth_city",
  "college_name",
  "hobbies",
  "brothers_count",
  "brothers_married_count",
  "sisters_count",
  "sisters_married_count",
  "father_name",
  "father_occupation",
  "mother_name",
  "mother_occupation",
  "siblings_note",
  "family_status",
  "family_location",
  "physical_status",
  "health_notes",
  "sub_community",
  "blood_group",
  "grew_up_in",
  "living_arrangement",
  "gotra",
  "rashi",
  "lagna",
  "nakshatra",
  "nakshatra_pada",
  "gana",
  "yoni_animal",
  "manglik",
  "citizenship",
  "pin_code",
  "current_country",
  "hobby_list",
  "pref_age_min",
  "pref_age_max",
  "pref_marital",
  "pref_maritals",
  "pref_education",
  "pref_educations",
  "pref_occupation",
  "pref_occupations",
  "pref_country",
  "pref_countries",
  "pref_notes",
  "known_languages",
  "pref_tongues",
  "pref_religions",
  "pref_communities",
  "pref_state",
  "pref_states",
  "pref_cities",
  "pref_height_min",
  "pref_height_max",
  "pref_diets",
  "pref_incomes",
  "pref_employed",
  "pref_managed",
  "pref_gothra",
  "pref_horoscope",
  "about",
  "religion_id",
  "community_id",
  "prefer_not_community",
  "subject_mobile",
  "phone_otp_verified_at",
  "member_code",
] as const satisfies readonly (keyof ProfileFormValues)[];

function isoDay(value: unknown): string {
  if (value == null || value === "") return "";
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  const raw = String(value).trim();
  const ymd = raw.match(/^(\d{4}-\d{2}-\d{2})/);
  if (ymd) return ymd[1];
  const parsed = Date.parse(raw);
  if (Number.isFinite(parsed)) return new Date(parsed).toISOString().slice(0, 10);
  return "";
}

function asFiniteNumber(value: unknown): number | null {
  if (value == null || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

const NUMBER_KEYS = [
  "height_cm",
  "children_count",
  "brothers_count",
  "brothers_married_count",
  "sisters_count",
  "sisters_married_count",
  "pref_age_min",
  "pref_age_max",
  "pref_height_min",
  "pref_height_max",
] as const satisfies readonly (keyof ProfileFormValues)[];

/** Strip Date / BigInt / class instances so Client Components can hydrate. */
export function jsonPlain<T>(value: T): T {
  try {
    return JSON.parse(
      JSON.stringify(value, (_key, item) => {
        if (typeof item === "bigint") return String(item);
        if (typeof item === "number" && !Number.isFinite(item)) return null;
        return item;
      }),
    ) as T;
  } catch {
    return value;
  }
}

/** Only JSON-safe fields the edit screen may keep. Never pass a live Supabase row. */
export function profileRecordForEdit(
  row: Record<string, unknown>,
): Record<string, unknown> & { id: string; subject_full_name: string; profile_type: string } {
  const values = formValuesFromProfile(row);
  return jsonPlain({
    ...values,
    id: String(row.id ?? values.id ?? ""),
    created_by: row.created_by == null ? "" : String(row.created_by),
    subject_full_name: values.subject_full_name || "",
    profile_type: values.profile_type === "vara" ? "vara" : "vadhu",
    about: values.about ?? null,
    intro_shown: typeof row.intro_shown === "string" ? row.intro_shown : null,
    creator_relationship:
      typeof row.creator_relationship === "string"
        ? row.creator_relationship
        : (values.creator_relationship ?? "self"),
  });
}

export function mediaClipsForEdit(
  rows: unknown,
): { id: string; kind: string; storage_path: string }[] {
  if (!Array.isArray(rows)) return [];
  return jsonPlain(
    rows
      .filter((row): row is Record<string, unknown> => Boolean(row && typeof row === "object"))
      .filter((row) => row.id != null && typeof row.storage_path === "string" && row.storage_path)
      .map((row) => ({
        id: String(row.id),
        kind: String(row.kind ?? ""),
        storage_path: String(row.storage_path),
      })),
  );
}

/** Drop join rows and other DB columns that cannot go into the client form. */
export function formValuesFromProfile(row: Record<string, unknown> | null | undefined): ProfileFormValues {
  const out: Record<string, unknown> = {};
  if (!row) return out;
  try {
    row = jsonPlain(row);
  } catch {
    /* keep the original row */
  }
  for (const key of FORM_VALUE_KEYS) {
    if (row[key] !== undefined) out[key] = row[key];
  }
  if (typeof out.subject_full_name !== "string") {
    out.subject_full_name = out.subject_full_name == null ? "" : String(out.subject_full_name);
  }
  if (typeof out.profile_type !== "string") {
    out.profile_type = out.profile_type == null ? "" : String(out.profile_type);
  }
  if (out.date_of_birth != null) out.date_of_birth = isoDay(out.date_of_birth);
  for (const key of NUMBER_KEYS) {
    if (out[key] != null) out[key] = asFiniteNumber(out[key]);
  }
  if (out.subject_mobile != null) out.subject_mobile = String(out.subject_mobile);
  if (out.hobby_list != null && !Array.isArray(out.hobby_list)) {
    out.hobby_list = null;
  }
  return out as ProfileFormValues;
}
