import { HOPE_BAG_KEYS, asStringList, joinDisplay, unpackHopeBag } from "@/lib/profile/multi-values";

const SKIP = new Set([
  "id",
  "created_by",
  "created_at",
  "updated_at",
  "member_code",
  "status",
  "is_complete",
  "prefer_not_community",
  "notify_profile_views",
  "notify_interest",
  "notify_match_email",
  "incognito_browse",
  "hide_last_seen",
  "hide_details_until_accept",
  "contact_release_mode",
]);

/** Legacy joined strings — skip when the list column is also in the save payload. */
const LEGACY_WHEN_LIST: Record<string, string> = {
  pref_marital: "pref_maritals",
  pref_education: "pref_educations",
  pref_occupation: "pref_occupations",
  pref_country: "pref_countries",
  pref_state: "pref_states",
};

const LABELS: Record<string, string> = {
  subject_full_name: "Name",
  surname: "Surname",
  about: "About",
  subject_mobile: "Mobile",
  current_city: "City",
  current_state: "State",
  native_city: "Native city",
  native_state: "Native state",
  occupation: "Work",
  qualification: "Education",
  employed_in: "Employment",
  income_band: "Annual income",
  employer_name: "Employer",
  intro_shown: "Introduction",
  hide_photo_until_accept: "Photo and video privacy",
  hide_from_communities: "Hidden from communities",
  hide_from_cities: "Hidden from cities",
  family_type: "Family type",
  family_status: "Family financial status",
  family_location: "Where the family lives",
  brothers_count: "Brothers",
  sisters_count: "Sisters",
  brothers_married_count: "Married brothers",
  sisters_married_count: "Married sisters",
  father_name: "Father's name",
  mother_name: "Mother's name",
  father_occupation: "Father's work",
  mother_occupation: "Mother's work",
  marital_status: "Marital status",
  children_count: "Children",
  date_of_birth: "Date of birth",
  birth_city: "City of birth",
  birth_time: "Time of birth",
  height_cm: "Height",
  diet: "Diet",
  gotra: "Gothra",
  religion_id: "Religion",
  community_id: "Community",
  siblings_note: "Family note",
  pref_age_min: "Preferred age from",
  pref_age_max: "Preferred age to",
  pref_height_min: "Preferred height from",
  pref_height_max: "Preferred height to",
  pref_marital: "Preferred marital status",
  pref_education: "Preferred education",
  pref_occupation: "Preferred work",
  pref_country: "Preferred country",
  pref_state: "Preferred state",
  pref_notes: "Preferred note",
  pref_tongues: "Preferred mother tongue",
  pref_religions: "Preferred religion",
  pref_communities: "Preferred community",
  pref_countries: "Preferred country",
  pref_states: "Preferred state",
  pref_cities: "Preferred city",
  pref_educations: "Preferred education",
  pref_occupations: "Preferred work",
  pref_maritals: "Preferred marital status",
  pref_employed: "Preferred employment",
  pref_incomes: "Preferred annual income",
  pref_diets: "Preferred diet",
  pref_managed: "Preferred family",
  pref_horoscope: "Preferred horoscope",
};

const BAG_FIELD = "pref community mode";

function listText(value: unknown) {
  const text = joinDisplay(asStringList(value), "");
  return text || clip(value);
}

function readableBag(raw: string) {
  const text = raw.replace(/…+$/, "").trim();
  if (Object.keys(unpackHopeBag(text)).length) return text;
  const pairs: string[] = [];
  const re = /"(pref_[a-z_]+)"\s*:\s*(\[[^\]]*\])/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text))) pairs.push(`"${match[1]}":${match[2]}`);
  return pairs.length ? `{${pairs.join(",")}}` : "";
}

export function presentField(field: string) {
  const key = field.replace(/ /g, "_");
  return LABELS[key] ?? LABELS[field] ?? field;
}

function bagChanges(before: unknown, after: unknown, skip: Set<string>) {
  const left = unpackHopeBag(readableBag(typeof before === "string" ? before : ""));
  const right = unpackHopeBag(readableBag(typeof after === "string" ? after : ""));
  const keys = [...new Set([...Object.keys(left), ...Object.keys(right)])];
  const rows: { field: string; from: string; to: string }[] = [];
  for (const key of keys) {
    if (skip.has(key)) continue;
    const from = joinDisplay(left[key] ?? [], "—");
    const to = joinDisplay(right[key] ?? [], "—");
    if (from === to) continue;
    rows.push({ field: LABELS[key] ?? key.replace(/_/g, " "), from, to });
  }
  return rows;
}

function clip(value: unknown) {
  if (value == null || value === "") return "—";
  const text = typeof value === "string" ? value.replace(/\s+/g, " ").trim() : String(value);
  if (!text || text === "null" || text === "undefined") return "—";
  return text.length > 4000 ? `${text.slice(0, 3997)}…` : text;
}

/** Treat null / "" / [] / "null" as the same empty value so saves do not spam the log. */
export function normalizeChangeValue(value: unknown): string {
  if (value == null) return "—";
  if (Array.isArray(value)) {
    return joinDisplay(asStringList(value), "—");
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
      const listed = asStringList(trimmed);
      if (listed.length) return joinDisplay(listed, "—");
      return "—";
    }
  }
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return clip(value);
}

function sameChangeValue(before: unknown, after: unknown) {
  return normalizeChangeValue(before) === normalizeChangeValue(after);
}

function dedupeChanges(rows: { field: string; from: string; to: string }[]) {
  const seen = new Map<string, { field: string; from: string; to: string }>();
  for (const row of rows) {
    if (row.from === row.to) continue;
    // Same field twice in one save → keep the later meaningful update.
    seen.set(row.field, row);
  }
  return [...seen.values()];
}

export function profileFieldChanges(before: Record<string, unknown>, after: Record<string, unknown>) {
  const changes: { field: string; from: string; to: string }[] = [];
  const afterKeys = new Set(Object.keys(after));
  const own = new Set([...afterKeys].filter((key) => key !== "pref_community_mode"));
  for (const key of Object.keys(after)) {
    if (SKIP.has(key) || key.endsWith("_at")) continue;
    const legacyList = LEGACY_WHEN_LIST[key];
    if (legacyList && afterKeys.has(legacyList)) continue;
    const from = before[key];
    const to = after[key];
    if (key === "pref_community_mode") {
      // Bag only fills gaps for prefs that are not also saved as top-level columns.
      changes.push(...bagChanges(from, to, own));
      continue;
    }
    if (sameChangeValue(from, to)) continue;
    const listed = HOPE_BAG_KEYS.includes(key as (typeof HOPE_BAG_KEYS)[number]);
    changes.push({
      field: LABELS[key] ?? key.replace(/_/g, " "),
      from: listed ? listText(from) || "—" : normalizeChangeValue(from),
      to: listed ? listText(to) || "—" : normalizeChangeValue(to),
    });
  }
  return dedupeChanges(changes).slice(0, 20);
}

export function expandStoredChange(field: string, from: string, to: string) {
  const bag =
    field === BAG_FIELD ||
    field === "Preferred community mode" ||
    field === "pref_community_mode" ||
    from.trim().startsWith("{") ||
    to.trim().startsWith("{");
  if (!bag) {
    const left = from && from !== "—" && from !== "Empty" ? from : "—";
    const right = to && to !== "—" && to !== "Empty" ? to : "—";
    if (left === right) return [];
    return [{ field: presentField(field), from: left, to: right }];
  }
  const rows = bagChanges(from === "—" || from === "Empty" ? "" : from, to === "—" || to === "Empty" ? "" : to, new Set());
  const cleaned = dedupeChanges(
    rows.map((row) => ({
      ...row,
      from: row.from === "—" ? "—" : row.from,
      to: row.to === "—" ? "—" : row.to,
    })),
  );
  if (cleaned.length) return cleaned;
  // Old opaque bag edits with no parseable keys — one summary line, not noise.
  if (normalizeChangeValue(from) !== normalizeChangeValue(to)) {
    return [{ field: "Partner preferences", from: "Earlier list", to: "Updated list" }];
  }
  return [];
}
