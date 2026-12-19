import { hasKundaliChart, hasKundaliDetails, kundaliInputFromProfile, kundaliScore } from "@/lib/match/kundali";
import { asStringList, unpackHopeBag } from "@/lib/profile/multi-values";
import { HOPE_ANY } from "@/lib/profile/options";
import { listedFits, rangeFits, type MatchSelf } from "@/lib/profile/match-compare";

export const KUNDALI_MIN = 18;

export const BROWSE_VIEWS = [
  "smart",
  "fits",
  "prefers",
  "new",
  "nearby",
  "community",
  "active",
  "open",
  "custom",
] as const;

export type BrowseView = (typeof BROWSE_VIEWS)[number];
export type BrowseRankView = "fits" | "prefers" | "kundali";
export type BrowseScoreRow = { id: string; score: string | null };

export function emptyBrowseBuckets<T>(): Record<BrowseView, T[]> {
  return {
    smart: [],
    fits: [],
    prefers: [],
    new: [],
    nearby: [],
    community: [],
    open: [],
    active: [],
    custom: [],
  };
}

export function parseBrowseView(raw?: string | string[] | null): BrowseView {
  if (Array.isArray(raw)) raw = raw[0];
  if (raw === "fits" || raw === "prefers") return "smart";
  if (raw === "kundali") return "new";
  if (raw && (BROWSE_VIEWS as readonly string[]).includes(raw)) return raw as BrowseView;
  return "smart";
}

type PreferenceEvidence = { hit: number; total: number };

const FACETS = [
  ["maritalStatus", HOPE_ANY.marital, "pref_maritals", "pref_marital"],
  ["diet", HOPE_ANY.diet, "pref_diets"],
  ["motherTongue", HOPE_ANY.language, "pref_tongues"],
  ["religionName", HOPE_ANY.religion, "pref_religions"],
  ["communityName", HOPE_ANY.community, "pref_communities"],
  ["currentCountry", HOPE_ANY.country, "pref_countries", "pref_country"],
  ["currentState", HOPE_ANY.state, "pref_states", "pref_state"],
  ["currentCity", HOPE_ANY.city, "pref_cities"],
  ["qualification", HOPE_ANY.education, "pref_educations", "pref_education"],
  ["occupation", HOPE_ANY.occupation, "pref_occupations", "pref_occupation"],
  ["employedIn", HOPE_ANY.employed, "pref_employed"],
  ["incomeBand", HOPE_ANY.income, "pref_incomes"],
] as const;

const FACET_LABELS: Record<(typeof FACETS)[number][0], string> = {
  maritalStatus: "marital status", diet: "diet", motherTongue: "language",
  religionName: "religion", communityName: "community", currentCountry: "location",
  currentState: "location", currentCity: "location", qualification: "education",
  occupation: "occupation", employedIn: "employment", incomeBand: "income range",
};

function rangeBound(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** Unset and unrestricted preferences are not evidence. Kundali is a separate rank. */
export function preferenceEvidence(
  owner: Record<string, unknown>, details: MatchSelf, onMatch?: (label: string) => void, skip?: ReadonlySet<string>,
): PreferenceEvidence {
  const score = { hit: 0, total: 0 };
  const legacyBag = unpackHopeBag(owner.pref_community_mode);
  const add = (match: boolean, label: string) => {
    score.total++;
    if (match) {
      score.hit++;
      onMatch?.(label);
    }
  };
  for (const [actual, minKey, maxKey, label] of [
    [details.ageYears, "pref_age_min", "pref_age_max", "age range"],
    [details.heightCm, "pref_height_min", "pref_height_max", "height range"],
  ] as const) {
    if (skip?.has(label === "age range" ? "age" : "height")) continue;
    const min = rangeBound(owner[minKey]);
    const max = rangeBound(owner[maxKey]);
    if (min != null && max != null && min <= max) add(rangeFits(actual, min, max) === true, label);
  }
  for (const [key, any, primary, legacy] of FACETS) {
    if (skip?.has(key)) continue;
    const values = restrictedValues(owner, key, any, primary, legacy, legacyBag);
    if (values) add(listedFits(details[key], values, any), FACET_LABELS[key]);
  }
  return score;
}

/** The owner's saved choices for a facet, or null when unset or "any". */
function restrictedValues(
  owner: Record<string, unknown>, key: string, any: string, primary: string, legacy: string | undefined,
  legacyBag: Record<string, string[]>,
): string[] | null {
  const saved = asStringList(owner[primary]);
  const previous = legacy && !saved.length ? asStringList(owner[legacy]) : [];
  const values = saved.length ? saved : previous.length ? previous : legacyBag[primary] ?? [];
  if (!values.length || values.some((value) =>
    ["any", any, key === "employedIn" ? "Any employment" : any].some((option) =>
      value.localeCompare(option, "en", { sensitivity: "base" }) === 0,
    )
  )) return null;
  return values;
}

/** Does this person fit the owner's own age, marital status and mother tongue choices? */
export function meetsCorePreferences(owner: Record<string, unknown>, details: MatchSelf): boolean {
  const min = rangeBound(owner.pref_age_min);
  const max = rangeBound(owner.pref_age_max);
  if (min != null && max != null && min <= max && rangeFits(details.ageYears, min, max) !== true) return false;
  const legacyBag = unpackHopeBag(owner.pref_community_mode);
  for (const [key, any, primary, legacy] of FACETS) {
    if (key !== "maritalStatus" && key !== "motherTongue") continue;
    const values = restrictedValues(owner, key, any, primary, legacy, legacyBag);
    if (values && !listedFits(details[key], values, any)) return false;
  }
  return true;
}

function inRange(actual: number | null, min: unknown, max: unknown, unknownPasses: boolean): boolean {
  const lo = rangeBound(min);
  const hi = rangeBound(max);
  if (lo == null || hi == null || lo > hi) return true;
  if (actual == null) return unknownPasses;
  return actual >= lo && actual <= hi;
}

const maritalKey = (value: string) => value.trim().toLowerCase().replace(/[\s-]+/g, "_");

/** Does this owner's stated choice for the facet allow the value? Unset or "any" allows everyone. */
function facetAllows(owner: Record<string, unknown>, key: "maritalStatus" | "religionName" | "communityName", value: string | null, unknownPasses: boolean): boolean {
  const facet = FACETS.find((item) => item[0] === key);
  if (!facet) return true;
  const values = restrictedValues(owner, key, facet[1], facet[2], facet[3], unpackHopeBag(owner.pref_community_mode));
  if (!values) return true;
  if (!value) return unknownPasses;
  if (key === "maritalStatus") return values.some((item) => maritalKey(item) === maritalKey(value));
  return listedFits(value, values, facet[1]);
}

/** What the common four leave to the tabs: Smart picks and Same community rank on everything else a member stated. */
export const COMMON_FOUR = new Set(["age", "maritalStatus", "motherTongue", "communityName"]);

/**
 * Three of the common four: age and marital status allowed by both profiles, and the mother tongue you chose.
 * (The fourth, community, is allowsCommunity.) Unset or "any" never restricts.
 */
export function fitsCommonThree(
  mine: Record<string, unknown>,
  their: Record<string, unknown>,
  mySelf: MatchSelf,
  theirSelf: MatchSelf,
): boolean {
  if (!meetsCorePreferences(mine, theirSelf)) return false;
  if (!inRange(mySelf.ageYears, their.pref_age_min, their.pref_age_max, true)) return false;
  if (!facetAllows(their, "maritalStatus", mySelf.maritalStatus, true)) return false;
  return true;
}

/** Community, the fourth of the common four: one of the communities the viewer chose; nothing chosen or "Any community" allows all. */
export function allowsCommunity(mine: Record<string, unknown>, communityName: string | null): boolean {
  return facetAllows(mine, "communityName", communityName, false);
}

/** What Smart picks adds on top of the common four: height and religion, allowed by both. */
export function fitsExtras(
  mine: Record<string, unknown>,
  their: Record<string, unknown>,
  mySelf: MatchSelf,
  theirSelf: MatchSelf,
): boolean {
  if (!inRange(theirSelf.heightCm, mine.pref_height_min, mine.pref_height_max, true)) return false;
  if (!facetAllows(mine, "religionName", theirSelf.religionName, false)) return false;
  if (!inRange(mySelf.heightCm, their.pref_height_min, their.pref_height_max, true)) return false;
  if (!facetAllows(their, "religionName", mySelf.religionName, true)) return false;
  return true;
}

function qualifies(score: PreferenceEvidence): boolean {
  return score.total > 0 && score.hit * 3 >= score.total * 2;
}

export function smartPreferenceMatch(
  mine: Record<string, unknown>,
  their: Record<string, unknown>,
  mySelf: MatchSelf,
  theirSelf: MatchSelf,
) {
  const reasons = new Set<string>();
  const yours = preferenceEvidence(mine, theirSelf, (label) => reasons.add(label));
  const theirs = preferenceEvidence(their, mySelf);
  const hit = yours.hit + theirs.hit;
  const total = yours.total + theirs.total;
  const count = `${hit} of ${total} stated ${total === 1 ? "preference" : "preferences"} matched`;
  return {
    hit, total,
    pass: qualifies(yours) || qualifies(theirs),
    percent: total ? Math.round((hit / total) * 100) : null,
    label: reasons.size
      ? `Fits your ${[...reasons].slice(0, 2).join(" and ")} preferences · ${count}`
      : count,
  };
}

/** Prefer a higher mutual match rate, then more matching evidence, before plan status. */
export function compareSmartEvidence(a: PreferenceEvidence, b: PreferenceEvidence): number {
  return b.hit * a.total - a.hit * b.total || b.hit - a.hit;
}

export function browseRank(
  view: BrowseRankView,
  mine: Record<string, unknown>,
  their: Record<string, unknown>,
  mySelf: MatchSelf,
  theirSelf: MatchSelf,
): { pass: boolean; score: number | null; label: string } {
  if (view === "fits" || view === "prefers") {
    const evidence = view === "fits" ? preferenceEvidence(mine, theirSelf) : preferenceEvidence(their, mySelf);
    return {
      pass: qualifies(evidence),
      score: evidence.total ? evidence.hit : null,
      label: `${evidence.hit} of ${evidence.total} stated preferences`,
    };
  }
  const theirChartReady = "has_birth_time" in their
    ? their.has_birth_time === true && hasKundaliChart(their)
    : hasKundaliDetails(their);
  if (!hasKundaliDetails(mine) || !theirChartReady) {
    return { pass: false, score: null, label: "Kundali not available" };
  }
  const score = kundaliScore(kundaliInputFromProfile(mine), kundaliInputFromProfile(their)).total;
  return { pass: score >= KUNDALI_MIN, score, label: `Kundali ${score} of 36` };
}
