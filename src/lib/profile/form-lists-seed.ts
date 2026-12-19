import { CITIES_BY_STATE, EDUCATION_OPTIONS, EMPLOYED_IN, FAMILY_TYPES, HEIGHT_CM_OPTIONS, HOPE_INCOME_BANDS, INCOME_BANDS, OCCUPATION_OPTIONS, specificEducations } from "@/lib/profile/catalog";
import { GOTRA_CHOICES } from "@/lib/profile/gotras";
import {
  BLOOD_GROUPS,
  CREATOR_ROLES,
  DIETS,
  FAMILY_STATUSES,
  GANAS,
  HOBBY_OPTIONS,
  HOPE_COUNTRIES,
  HOROSCOPE_PREF,
  INDIAN_STATES,
  MANGLIK_OPTIONS,
  MARITAL_STATUSES,
  MOTHER_TONGUES,
  NAKSHATRA_PADAS,
  NAKSHATRAS,
  NATIVE_COUNTRIES,
  PHYSICAL_STATUSES,
  PREF_MANAGED,
  RASHIS,
  RESIDENCY_STATUSES,
  YONI_ANIMALS,
  withDontKnow,
  withNotApplicable,
} from "@/lib/profile/options";
import { compareLabel, emptyFormLists, pinIndiaFirst, sortLabels, type FormLists } from "@/lib/profile/form-lists";

function cityKey(state: string, name: string) {
  return `${state}\0${name.trim().toLowerCase()}`;
}

/** Cities only (districts are not listed as cities), with no duplicate names in a state. */
export function uniqueCities(rows: { state: string; name: string }[]) {
  const seen = new Set<string>();
  const out: { state: string; name: string }[] = [];
  const add = (state: string, name: string) => {
    const clean = name.trim();
    if (!state || !clean) return;
    const key = cityKey(state, clean);
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ state, name: clean });
  };
  for (const row of rows ?? []) {
    if (!row || typeof row !== "object") continue;
    add(String(row.state ?? ""), String(row.name ?? ""));
  }
  return out;
}

function take(loaded: string[] | undefined, seed: readonly string[], sort: "alpha" | "keep" = "keep"): string[] {
  const src = loaded?.length ? loaded : [...seed];
  return sort === "alpha" ? sortLabels(src) : [...src];
}

export function listsFromSeed(): FormLists {
  return {
    states: [...INDIAN_STATES],
    cities: uniqueCities(
      Object.entries(CITIES_BY_STATE).flatMap(([state, names]) => names.map((name) => ({ state, name }))),
    ),
    educations: [...EDUCATION_OPTIONS],
    occupations: [...OCCUPATION_OPTIONS],
    tongues: [...MOTHER_TONGUES],
    diets: [...DIETS],
    heights: [...HEIGHT_CM_OPTIONS],
    marital: MARITAL_STATUSES.map((m) => ({ value: m.value, label: m.label })),
    incomes: [...INCOME_BANDS],
    hopeIncomes: [...HOPE_INCOME_BANDS],
    employedIn: [...EMPLOYED_IN],
    families: [...FAMILY_TYPES],
    familyStatuses: [...FAMILY_STATUSES],
    physicalStatuses: [...PHYSICAL_STATUSES],
    bloodGroups: [...BLOOD_GROUPS],
    hobbies: [...HOBBY_OPTIONS],
    countries: [...NATIVE_COUNTRIES],
    hopeCountries: [...HOPE_COUNTRIES],
    residency: [...RESIDENCY_STATUSES],
    gotras: [...GOTRA_CHOICES],
    prefManaged: [...PREF_MANAGED],
    horoscopePref: [...HOROSCOPE_PREF],
    creatorRoles: CREATOR_ROLES.map((r) => ({ value: r.value, label: r.label, hint: r.hint })),
    rashis: [...RASHIS],
    nakshatras: [...NAKSHATRAS],
    nakshatraPadas: [...NAKSHATRA_PADAS],
    ganas: [...GANAS],
    yoniAnimals: [...YONI_ANIMALS],
    manglik: [...MANGLIK_OPTIONS],
  };
}

/**
 * One rule keeps the City list from drifting: for every state the app knows, the list in code decides, so
 * removing a town there really removes it. The database only adds places for states the code does not list
 * (such as the overseas "Other" group).
 */
export function cityRowsOutsideCode(rows: { state: string; name: string }[] | undefined) {
  const known = new Set(Object.keys(CITIES_BY_STATE));
  return (rows ?? []).filter((row) => row && !known.has(String(row.state ?? "")));
}

export function enrichFormLists(loaded: Partial<FormLists> | FormLists): FormLists {
  const seed = listsFromSeed();
  const filled = emptyFormLists();
  for (const key of Object.keys(filled) as (keyof FormLists)[]) {
    const value = loaded?.[key];
    if (Array.isArray(value)) (filled[key] as FormLists[typeof key]) = value as FormLists[typeof key];
  }
  const educations = specificEducations(filled.educations.length ? filled.educations : seed.educations);
  const citySource = uniqueCities([...cityRowsOutsideCode(filled.cities), ...seed.cities]);
  const cities = [...citySource].sort((a, b) => {
    const state = compareLabel(a.state, b.state);
    return state || compareLabel(a.name, b.name);
  });
  return {
    ...emptyFormLists(),
    states: take(filled.states, seed.states, "alpha"),
    cities,
    educations: sortLabels(educations),
    occupations: take(filled.occupations, seed.occupations, "alpha"),
    tongues: sortLabels([...new Set([...(filled.tongues ?? []), ...seed.tongues])]),
    diets: take(filled.diets, seed.diets, "alpha"),
    heights: [...(filled.heights.length ? filled.heights : seed.heights)].map(Number).filter((n) => Number.isFinite(n)).sort((a, b) => a - b),
    marital: filled.marital.length ? filled.marital : seed.marital,
    incomes: take(filled.incomes, seed.incomes),
    hopeIncomes: [...new Set(take(filled.hopeIncomes, seed.hopeIncomes).map((item) => item.replace(/^Greater than\b/i, "More than")))],
    employedIn: take(filled.employedIn, seed.employedIn, "alpha"),
    families: take(filled.families, seed.families, "alpha"),
    familyStatuses: take(filled.familyStatuses, seed.familyStatuses),
    physicalStatuses: withDontKnow(take(filled.physicalStatuses, seed.physicalStatuses, "alpha")),
    bloodGroups: withDontKnow(take(filled.bloodGroups, seed.bloodGroups)),
    hobbies: take(filled.hobbies, seed.hobbies, "alpha"),
    countries: pinIndiaFirst(take(filled.countries, seed.countries)),
    hopeCountries: pinIndiaFirst(take(filled.hopeCountries, seed.hopeCountries)),
    residency: take(filled.residency, seed.residency, "alpha"),
    gotras: withNotApplicable(take(filled.gotras, seed.gotras, "alpha")),
    prefManaged: take(filled.prefManaged, seed.prefManaged),
    horoscopePref: take(filled.horoscopePref, seed.horoscopePref),
    creatorRoles: filled.creatorRoles.length ? filled.creatorRoles : seed.creatorRoles,
    rashis: withNotApplicable(take(filled.rashis, seed.rashis)),
    nakshatras: withNotApplicable(take(filled.nakshatras, seed.nakshatras)),
    nakshatraPadas: withNotApplicable(take(filled.nakshatraPadas, seed.nakshatraPadas)),
    ganas: withNotApplicable(take(filled.ganas, seed.ganas)),
    yoniAnimals: withNotApplicable(take(filled.yoniAnimals, seed.yoniAnimals, "alpha")),
    manglik: withNotApplicable(take(filled.manglik, seed.manglik)),
  };
}
