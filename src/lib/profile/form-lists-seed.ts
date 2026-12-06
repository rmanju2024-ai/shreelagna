import { CITIES_BY_STATE, EDUCATION_OPTIONS, EMPLOYED_IN, FAMILY_TYPES, HEIGHT_CM_OPTIONS, HOPE_INCOME_BANDS, INCOME_BANDS, OCCUPATION_OPTIONS, specificEducations } from "@/lib/profile/catalog";
import { DISTRICTS_BY_STATE } from "@/lib/profile/districts-by-state";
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

/** Towns already on file, plus every district, with no duplicate names in a state. */
export function citiesWithDistricts(rows: { state: string; name: string }[]) {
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
  for (const row of rows) add(row.state, row.name);
  for (const [state, names] of Object.entries(DISTRICTS_BY_STATE)) {
    for (const name of names) add(state, name);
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
    cities: citiesWithDistricts(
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

export function enrichFormLists(loaded: FormLists): FormLists {
  const seed = listsFromSeed();
  const educations = specificEducations(loaded.educations.length ? loaded.educations : seed.educations);
  const citySource = citiesWithDistricts([...(loaded.cities.length ? loaded.cities : []), ...seed.cities]);
  const cities = [...citySource].sort((a, b) => {
    const state = compareLabel(a.state, b.state);
    return state || compareLabel(a.name, b.name);
  });
  return {
    ...emptyFormLists(),
    states: take(loaded.states, seed.states, "alpha"),
    cities,
    educations: sortLabels(educations),
    occupations: take(loaded.occupations, seed.occupations, "alpha"),
    tongues: sortLabels([...new Set([...(loaded.tongues ?? []), ...seed.tongues])]),
    diets: take(loaded.diets, seed.diets, "alpha"),
    heights: [...(loaded.heights.length ? loaded.heights : seed.heights)].sort((a, b) => a - b),
    marital: loaded.marital.length ? loaded.marital : seed.marital,
    incomes: take(loaded.incomes, seed.incomes),
    hopeIncomes: [...new Set(take(loaded.hopeIncomes, seed.hopeIncomes).map((item) => item.replace(/^Greater than\b/i, "More than")))],
    employedIn: take(loaded.employedIn, seed.employedIn, "alpha"),
    families: take(loaded.families, seed.families, "alpha"),
    familyStatuses: take(loaded.familyStatuses, seed.familyStatuses),
    physicalStatuses: withDontKnow(take(loaded.physicalStatuses, seed.physicalStatuses, "alpha")),
    bloodGroups: withDontKnow(take(loaded.bloodGroups, seed.bloodGroups)),
    hobbies: take(loaded.hobbies, seed.hobbies, "alpha"),
    countries: pinIndiaFirst(take(loaded.countries, seed.countries)),
    hopeCountries: pinIndiaFirst(take(loaded.hopeCountries, seed.hopeCountries)),
    residency: take(loaded.residency, seed.residency, "alpha"),
    gotras: withNotApplicable(take(loaded.gotras, seed.gotras, "alpha")),
    prefManaged: take(loaded.prefManaged, seed.prefManaged),
    horoscopePref: take(loaded.horoscopePref, seed.horoscopePref),
    creatorRoles: loaded.creatorRoles.length ? loaded.creatorRoles : seed.creatorRoles,
    rashis: withNotApplicable(take(loaded.rashis, seed.rashis)),
    nakshatras: withNotApplicable(take(loaded.nakshatras, seed.nakshatras)),
    nakshatraPadas: withNotApplicable(take(loaded.nakshatraPadas, seed.nakshatraPadas)),
    ganas: withNotApplicable(take(loaded.ganas, seed.ganas)),
    yoniAnimals: withNotApplicable(take(loaded.yoniAnimals, seed.yoniAnimals, "alpha")),
    manglik: withNotApplicable(take(loaded.manglik, seed.manglik)),
  };
}
