export const PROFILE_EDIT_SECTIONS = ["about", "personal", "faith", "work", "family", "partner"] as const;

export type ProfileEditSection = (typeof PROFILE_EDIT_SECTIONS)[number];

export type ProfileEditTarget = ProfileEditSection | "album";

export function isProfileEditSection(value: string): value is ProfileEditSection {
  return (PROFILE_EDIT_SECTIONS as readonly string[]).includes(value);
}

export function isProfileEditTarget(value: string): value is ProfileEditTarget {
  return value === "album" || isProfileEditSection(value);
}

/** One vocabulary for create wizard, edit tabs, and profile view. */
export const PROFILE_SECTION_NAV = [
  { id: "album", short: "Photos", label: "Photos", mark: "Photograph" },
  { id: "personal", short: "Personal", label: "Personal", mark: "Name" },
  { id: "about", short: "Intro", label: "Introduction", mark: "Introduction" },
  { id: "work", short: "Education", label: "Education & work", mark: "Occupation" },
  { id: "family", short: "Family", label: "Family", mark: "Family" },
  { id: "faith", short: "Faith", label: "Faith & Kundali", mark: "Religion" },
  { id: "partner", short: "Match", label: "Partner preference", mark: "Partner" },
] as const;

export type ProfileNavId = (typeof PROFILE_SECTION_NAV)[number]["id"];

/** The tab after `current` in edit order, or null on the last one. */
export function nextEditTab(current: string): ProfileNavId | null {
  const at = PROFILE_SECTION_NAV.findIndex((tab) => tab.id === current);
  return at >= 0 ? (PROFILE_SECTION_NAV[at + 1]?.id ?? null) : null;
}

const CREATE_STEP_HINTS: Record<ProfileNavId, string> = {
  album: "Album of up to two photos — a face photo is required before the next page",
  personal: "Who, identity and contact",
  about: "Words, a video under 90 seconds (100 MB), or a voice note under 3 minutes. No mobile, email, or address",
  work: "Education, occupation and income",
  family: "Family background",
  faith: "Religion plus optional Kundali — birth time, Rashi and Nakshatra (date of birth alone is not enough)",
  partner: "What you are looking for",
};

/** Same order and labels as edit tabs (`PROFILE_SECTION_NAV`). */
export const PROFILE_CREATE_STEPS = PROFILE_SECTION_NAV.map((tab, index) => ({
  id: index + 1,
  short: tab.short,
  title: tab.label,
  hint: CREATE_STEP_HINTS[tab.id],
  mark: tab.mark,
  navId: tab.id,
}));

export const PROFILE_WIZARD_STEP_COUNT = PROFILE_CREATE_STEPS.length;

export function clampWizardStep(step: number): number {
  return Number.isFinite(step) ? Math.min(PROFILE_WIZARD_STEP_COUNT, Math.max(1, step)) : 1;
}

export const SECTION_TITLES: Record<ProfileEditTarget, string> = {
  about: "Introduction",
  personal: "Personal",
  faith: "Faith & Kundali",
  work: "Education & work",
  family: "Family",
  partner: "Partner preference",
  album: "Photos",
};

export const PROFILE_VIEW_PANEL = {
  photos: "Photos",
  personal: "Personal",
  more: "Education, family & more",
  partner: "Partner preference",
  kundali: "Kundali report",
} as const;

export const SECTION_FORM_KEYS: Record<ProfileEditSection, readonly string[]> = {
  about: ["about"],
  personal: [
    "profile_type",
    "subject_full_name",
    "surname",
    "date_of_birth",
    "grew_up_in",
    "blood_group",
    "height_cm",
    "mother_tongue",
    "known_languages",
    "hobbies",
    "marital_status",
    "children_count",
    "diet",
    "subject_mobile",
    "native_country",
    "native_state",
    "native_city",
    "current_country",
    "current_state",
    "current_city",
    "citizenship",
    "living_arrangement",
    "physical_status",
    "health_notes",
    "hobby_list",
  ],
  faith: [
    "birth_time",
    "birth_city",
    "religion_id",
    "community_id",
    "sub_community",
    "gotra",
    "rashi",
    "lagna",
    "nakshatra",
    "nakshatra_pada",
    "gana",
    "yoni_animal",
    "manglik",
  ],
  work: [
    "qualification",
    "college_name",
    "occupation",
    "employed_in",
    "employer_name",
    "income_band",
    "settle_abroad",
    "future_ambition",
  ],
  family: [
    "creator_relationship",
    "family_type",
    "family_status",
    "family_location",
    "brothers_count",
    "brothers_married_count",
    "sisters_count",
    "sisters_married_count",
    "father_name",
    "father_occupation",
    "mother_name",
    "mother_occupation",
    "siblings_note",
  ],
  partner: [
    "pref_age_min",
    "pref_age_max",
    "pref_height_min",
    "pref_height_max",
    "pref_maritals",
    "pref_tongues",
    "pref_religions",
    "pref_communities",
    "pref_countries",
    "pref_states",
    "pref_cities",
    "pref_horoscope",
    "pref_educations",
    "pref_occupations",
    "pref_employed",
    "pref_incomes",
    "pref_diets",
    "pref_managed",
  ],
};

export const SECTION_PAYLOAD_KEYS: Record<ProfileEditSection, readonly string[]> = {
  about: ["about", "intro_shown"],
  personal: [
    "subject_full_name",
    "surname",
    "date_of_birth",
    "grew_up_in",
    "blood_group",
    "height_cm",
    "mother_tongue",
    "known_languages",
    "hobbies",
    "marital_status",
    "children_count",
    "diet",
    "subject_mobile",
    "native_country",
    "native_state",
    "native_city",
    "current_country",
    "current_state",
    "current_city",
    "citizenship",
    "living_arrangement",
    "physical_status",
    "health_notes",
    "hobby_list",
  ],
  faith: [
    "birth_time",
    "birth_city",
    "religion_id",
    "community_id",
    "sub_community",
    "gotra",
    "rashi",
    "lagna",
    "nakshatra",
    "nakshatra_pada",
    "gana",
    "yoni_animal",
    "manglik",
  ],
  work: [
    "qualification",
    "college_name",
    "occupation",
    "employed_in",
    "employer_name",
    "income_band",
    "settle_abroad",
    "future_ambition",
  ],
  family: [
    "family_type",
    "family_status",
    "family_location",
    "brothers_count",
    "brothers_married_count",
    "sisters_count",
    "sisters_married_count",
    "father_name",
    "father_occupation",
    "mother_name",
    "mother_occupation",
    "siblings_note",
  ],
  partner: [
    "pref_age_min",
    "pref_age_max",
    "pref_height_min",
    "pref_height_max",
    "pref_marital",
    "pref_maritals",
    "pref_tongues",
    "pref_religions",
    "pref_communities",
    "pref_country",
    "pref_countries",
    "pref_state",
    "pref_states",
    "pref_cities",
    "pref_horoscope",
    "pref_education",
    "pref_educations",
    "pref_occupation",
    "pref_occupations",
    "pref_employed",
    "pref_incomes",
    "pref_diets",
    "pref_managed",
    "pref_community_mode",
  ],
};

export const GAP_TO_SECTION: Record<string, ProfileEditTarget> = {
  name: "personal",
  surname: "personal",
  dob: "personal",
  city: "personal",
  living: "personal",
  height: "personal",
  marital: "personal",
  mobile: "personal",
  birth_city: "faith",
  birth_time: "faith",
  health: "personal",
  qualification: "work",
  occupation: "work",
  income: "work",
  employed: "work",
  company: "work",
  college: "work",
  about: "about",
  intro: "about",
  intro_conflict: "album",
  photo: "album",
  pref_age: "partner",
  pref: "partner",
  family_status: "family",
  family_location: "family",
  siblings: "family",
  father: "family",
  mother: "family",
};

export function pickSectionRecord<T extends Record<string, unknown>>(
  record: T,
  keys: readonly string[],
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of keys) {
    if (key in record) out[key] = record[key];
  }
  return out;
}

export function portraitTabForSection(section: string | undefined): string | undefined {
  if (section === "about" || section === "album") return "personal";
  if (isProfileEditSection(section ?? "")) return section;
  return undefined;
}
