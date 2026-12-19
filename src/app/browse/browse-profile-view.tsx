import { ProfileRedesign, type ProfileData } from "@/app/browse/profile-redesign";
import { ProfileViewBeacon } from "@/app/browse/profile-view-beacon";
import { discoverResultsReturnHref, isStaffProfilePreview, profileLeaveTarget, profileOpenHref, withDiscoverResultsReturn } from "@/lib/ui/dismiss";
import { contactMayRelease, parseContactReleaseMode } from "@/lib/match/profile-settings";
import { displayFirstName, profileCreatorInfo } from "@/lib/profile/options";
import { parentSentence } from "@/lib/profile/parent-line";
import { ensureAppUser, getAuth } from "@/lib/auth/session";
import { compareKundaliProfiles, kundaliUnavailableLabel } from "@/lib/match/kundali";
import { hiddenFromViewer } from "@/lib/match/hide-from";
import { detailsVisible, discoverPhotosVisible } from "@/lib/match/photo-privacy";
import { workingProfileId } from "@/lib/profile/working-profile";
import { publicMediaUrl } from "@/lib/match/inbox-card";
import { lastOnlineLine } from "@/lib/profile/last-seen";
import {
  effectiveInterestStatus,
  hasAcceptedInterest,
  interestExpiredOutcomeNote,
  interestPairOrFilter,
  interestRowForPair,
  interestThreadState,
  orderedProfilePair,
} from "@/lib/match/interest-status";
import { loadInterestQuota, loadWorkingMembership } from "@/lib/membership/load";
import {
  canViewProfile,
  isListedProfileStatus,
  isPublicProfileStatus,
  listedPeerOpenFallback,
  profileUnavailableCopy,
  profileUnavailableReason,
  type ProfileType,
  type ProfileUnavailableReason,
} from "@/lib/profile/visibility";
import { createServiceClient } from "@/lib/supabase/server";
import { PROFILE_COLUMNS, PROFILE_COLUMNS_WITH_JOINS } from "@/lib/profile/read-columns";
import { redirect } from "next/navigation";
import { HardNavLink } from "@/components/hard-nav-link";
import { btnGhost } from "@/lib/ui/classes";
import {
  ageFromDob,
  extrasFromMedia,
  completenessFromRecord,
  completenessScore,
  formatBirthTime,
  smsOtpRequiredFromEnv,
} from "@/lib/profile/completeness";
import { viewerEmailVerified } from "@/lib/profile/house-ready";
import { verificationMarks } from "@/lib/verification/marks";
import {
  maritalAsksChildren, maritalLabel, NATIVE_COUNTRIES, HOPE_ANY, MOTHER_TONGUES,
} from "@/lib/profile/options";
import { asStringList, hopeDisplay, hopeValues, languagesKnown } from "@/lib/profile/multi-values";
import { ABOUT_MIN, aboutPlainText } from "@/lib/profile/about-html";
import { hopeComparisons, matchSelfFromProfile, preferenceFitScore } from "@/lib/profile/match-compare";

function nestedName(value: unknown): string | undefined {
  if (Array.isArray(value) && value[0] && typeof value[0] === "object" && "name" in value[0]) {
    return String((value[0] as { name: unknown }).name);
  }
  if (value && typeof value === "object" && "name" in value) {
    return String((value as { name: unknown }).name);
  }
  return undefined;
}

function asProfileType(value: unknown): ProfileType | null {
  return value === "vadhu" || value === "vara" ? value : null;
}

function UnavailableBrowse({
  from,
  resultsHref,
  reason = "gone",
}: {
  from?: string;
  resultsHref: string | null;
  reason?: ProfileUnavailableReason;
}) {
  const leave = profileLeaveTarget(from);
  const exitHref = resultsHref ?? leave.href;
  const label = resultsHref
    ? "Back to results"
    : from === "discover" || !from
      ? "Back to Discover"
      : leave.label;
  const copy = profileUnavailableCopy(reason);
  return (
    <div className="browse-profile-view">
      <div className="browse-profile-missing">
        <p className="text-xs uppercase tracking-[0.2em] text-[var(--accent)]">Search</p>
        <h1 className="mt-2 font-[family-name:var(--font-display)] text-4xl">{copy.title}</h1>
        <p className="mt-4 max-w-xl text-sm text-[var(--muted)]">{copy.body}</p>
        <HardNavLink className={`${btnGhost} mt-4`} href={exitHref}>
          {label}
        </HardNavLink>
      </div>
    </div>
  );
}

function dash(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  const text = String(value);
  return text === "—" || text === "null" || text === "undefined" ? "—" : text;
}

/** Reads naturally after "works as <role>"; null means the sector replaces the sentence. */
function workPlace(value: unknown): { place: string } | { status: string } {
  const text = dash(value).trim();
  const key = text.toLowerCase();
  const places: Record<string, string> = {
    "private company": "in a private company",
    private: "in the private sector",
    "private sector": "in the private sector",
    "public sector": "in the public sector",
    government: "in government service",
    defence: "in the defence services",
    startup: "at a startup",
    "overseas employer": "with an overseas employer",
    "non-profit / ngo": "in a non-profit organisation",
    "business / self-employed": "in their own business",
    "family business": "in the family business",
    "freelance / contract": "on a freelance or contract basis",
    "professional practice": "in their own professional practice",
    "work from home": "from home",
  };
  const statuses: Record<string, string> = {
    "not working": "is currently not working",
    retired: "is retired",
    student: "is a student",
  };
  if (statuses[key]) return { status: statuses[key] };
  return { place: places[key] ?? `in the ${key} sector` };
}

function workSentence(who: string, profile: Record<string, unknown>): string | null {
  const job = hasValue(profile.occupation) ? `**${dash(profile.occupation)}**` : null;
  const employer = hasValue(profile.employer_name) ? `**${dash(profile.employer_name)}**` : null;
  const where = hasValue(profile.employed_in) ? workPlace(profile.employed_in) : null;
  if (where && "status" in where) return `${who} ${where.status}`;
  const place = where && "place" in where ? where.place : null;
  if (job && employer && place) return `${who} works as ${job} at ${employer}, ${place}`;
  if (job && employer) return `${who} works as ${job} at ${employer}`;
  if (job && place) return `${who} works as ${job} ${place}`;
  if (job) return `${who} works as ${job}`;
  if (employer) return `${who} works at ${employer}${place ? `, ${place}` : ""}`;
  return place ? `${who} works ${place}` : null;
}

function hasValue(value: unknown): boolean {
  const text = dash(value);
  return text !== "—";
}

function asCount(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function sayCount(n: number): string {
  const words = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
  return n >= 0 && n < words.length ? words[n] : String(n);
}

function line(text: string | null | undefined): string | null {
  if (!text?.trim()) return null;
  return `${text.trim().replace(/[.]+$/, "")}.`;
}

function linesOf(...parts: Array<string | null | undefined>): string[] {
  return parts.map(line).filter((part): part is string => Boolean(part));
}

function asRole(value: unknown): string {
  const text = dash(value);
  if (!hasValue(text)) return text;
  if (text === text.toUpperCase()) return text;
  return text.charAt(0).toLowerCase() + text.slice(1);
}

function siblingPair(brothers: unknown, brothersMarried: unknown, sisters: unknown, sistersMarried: unknown): string | null {
  const b = asCount(brothers);
  const s = asCount(sisters);
  if (b === null && s === null) return null;
  const bm = asCount(brothersMarried);
  const sm = asCount(sistersMarried);
  if ((b === 0 || b === null) && (s === 0 || s === null) && b !== null && s !== null) return "No brothers or sisters";
  if (b === 1 && s === 1) {
    if (bm === 0 && sm === 0) return "One brother and one sister (neither married)";
    if (bm === 1 && sm === 1) return "One brother and one sister (both married)";
    if (bm === 0 && sm === 1) return "One brother (unmarried) and one sister (married)";
    if (bm === 1 && sm === 0) return "One brother (married) and one sister (unmarried)";
    return "One brother and one sister";
  }
  const parts = [siblingSummary("brother", brothers, brothersMarried), siblingSummary("sister", sisters, sistersMarried)].filter(
    (part): part is string => Boolean(part),
  );
  return parts.length ? parts.join("; ") : null;
}

function siblingSummary(kind: "brother" | "sister", totalRaw: unknown, marriedRaw: unknown): string | null {
  const total = asCount(totalRaw);
  if (total === null) return null;
  const married = asCount(marriedRaw);
  const plural = kind === "brother" ? "brothers" : "sisters";
  const one = kind === "brother" ? "brother" : "sister";
  if (total === 0) return kind === "brother" ? "No brothers" : "No sisters";
  const noun = total === 1 ? one : plural;
  const head = `${sayCount(total)[0].toUpperCase()}${sayCount(total).slice(1)} ${noun}`;
  if (married === null) return head;
  if (married <= 0) return `${head} (none married)`;
  if (married >= total) return total === 1 ? `${head} (married)` : `${head} (${sayCount(married)} married)`;
  if (married === 1) return `${head} (one married)`;
  return `${head} (${sayCount(married)} married)`;
}

function formatDob(value: unknown): string | null {
  if (!hasValue(value)) return null;
  const raw = dash(value);
  const at = new Date(`${raw}T00:00:00`);
  if (Number.isNaN(at.getTime())) return raw;
  return at.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
}

function fact(k: string, v: unknown): { k: string; v: string } | null {
  return hasValue(v) ? { k, v: dash(v) } : null;
}

function factsOf(...rows: Array<{ k: string; v: string; lock?: boolean } | null | undefined>) {
  return rows.filter((row): row is { k: string; v: string; lock?: boolean } => Boolean(row));
}

function lockFact(k: string) {
  return { k, v: "", lock: true as const };
}

function placeLine(city: unknown, state: unknown, country: unknown): string | null {
  const bits = [city, state, country].filter(hasValue).map(dash);
  return bits.length ? bits.join(", ") : null;
}

function countryKey(value: unknown): string | null {
  if (!hasValue(value)) return null;
  return dash(value).trim().toLowerCase().replace(/\.+$/, "").replace(/\s+/g, " ");
}

const COUNTRY_KEYS = new Set(NATIVE_COUNTRIES.map((name) => countryKey(name)).filter((name): name is string => Boolean(name)));

function listedCountry(value: unknown): string | null {
  const key = countryKey(value);
  return key && COUNTRY_KEYS.has(key) ? key : null;
}

function grewCountryKey(grewUp: unknown, nativeCountry: unknown): string | null {
  const native = listedCountry(nativeCountry) ?? countryKey(nativeCountry);
  if (!hasValue(grewUp)) return native;
  const bits = dash(grewUp)
    .split(/[,/|]/)
    .map((bit) => listedCountry(bit))
    .filter((bit): bit is string => Boolean(bit));
  return bits[0] ?? native;
}

function grewUpSentence(who: string, grewUp: unknown, nativeCountry: unknown, currentCountry: unknown): string | null {
  const now = listedCountry(currentCountry) ?? countryKey(currentCountry);
  const then = grewCountryKey(grewUp, nativeCountry);
  if (now && then && now === then) return null;
  const shown = hasValue(grewUp) ? dash(grewUp) : hasValue(nativeCountry) ? dash(nativeCountry) : null;
  if (!shown || (now && (listedCountry(shown) ?? countryKey(shown)) === now)) return null;
  return `${who} grew up in ${shown}`;
}

function profileHeadline(fullName: unknown, surname: unknown): { name: string; surname?: string } {
  const raw = typeof fullName === "string" ? fullName.trim() : "";
  const name = displayFirstName(raw || "Member");
  const sur = typeof surname === "string" ? surname.trim() : "";
  if (!sur || sur.toLowerCase() === name.toLowerCase()) return { name };
  return { name, surname: sur };
}

function birthTimeLabel(value: unknown): string | null {
  if (!hasValue(value)) return null;
  return formatBirthTime(dash(value)) ?? dash(value);
}

function sameLabel(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a?.trim() || !b?.trim()) return false;
  return a.trim().localeCompare(b.trim(), "en", { sensitivity: "base" }) === 0;
}

function hopeIsSet(row: Record<string, unknown>, fields: string[], anyLabel: string): boolean {
  const prefs = hopeValues(row, ...(fields as [string, ...string[]]));
  return Boolean(prefs.length && !prefs.some((item) => sameLabel(item, anyLabel)));
}

function textOf(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function earnsWell(band: unknown): boolean {
  const text = textOf(band);
  if (!text || /prefer not|student|up to/i.test(text)) return false;
  if (/crore/i.test(text)) return true;
  const first = text.match(/(\d+)/);
  return first ? Number(first[1]) >= 10 : false;
}

function countOf(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value) && value >= 0) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return null;
}

function settledLine(row: Record<string, unknown>, totalKey: string, marriedKey: string, word: string): string | null {
  const total = countOf(row[totalKey]);
  const married = countOf(row[marriedKey]);
  if (total == null || married == null || total < 1 || married < 1 || married > total) return null;
  if (married === total) return total === 1 ? `The ${word} is married` : `All ${total} ${word}s are married`;
  return married === 1 ? `1 ${word} is married` : `${married} of ${total} ${word}s are married`;
}

const GRADUATE_OR_ABOVE = new Set([
  "Graduate",
  "Postgraduate",
  "Pursuing master's",
  "B.A.",
  "B.Com",
  "B.Sc",
  "B.E. / B.Tech",
  "BCA",
  "BBA",
  "B.Pharm",
  "B.Arch",
  "LL.B.",
  "MBBS",
  "BDS",
  "B.Ed",
  "BAMS",
  "BHMS",
  "M.A.",
  "M.Com",
  "M.Sc",
  "M.E. / M.Tech",
  "MBA",
  "MCA",
  "M.Pharm",
  "LL.M.",
  "MD / MS",
  "M.Phil",
  "Ph.D.",
  "CA",
  "CS",
  "CMA",
]);

const KNOWN_CITIES = new Set(
  [
    "Ahmedabad",
    "Bengaluru",
    "Bangalore",
    "Chandigarh",
    "Chennai",
    "Coimbatore",
    "Delhi",
    "Gurugram",
    "Gurgaon",
    "Hyderabad",
    "Indore",
    "Jaipur",
    "Kochi",
    "Kolkata",
    "Lucknow",
    "Mumbai",
    "Nagpur",
    "Noida",
    "Pune",
    "Surat",
    "Thiruvananthapuram",
    "Visakhapatnam",
  ].map((city) => city.toLowerCase()),
);

function hobbyLine(row: Record<string, unknown>): string | null {
  const hobbies = asStringList(row.hobby_list).map((item) => item.trim()).filter(Boolean).slice(0, 2);
  if (!hobbies.length) return null;
  return hobbies.length === 1 ? `Hobby · ${hobbies[0]}` : `Hobbies · ${hobbies.join(", ")}`;
}

function knownCity(city: unknown): string | null {
  const name = textOf(city);
  if (!name || !KNOWN_CITIES.has(name.toLowerCase())) return null;
  return name;
}

function sharedInterest(mine: Record<string, unknown>, theirs: Record<string, unknown>): string | null {
  const mineHobbies = asStringList(mine.hobby_list);
  const theirHobbies = asStringList(theirs.hobby_list);
  return theirHobbies.find((item) => mineHobbies.some((mineItem) => sameLabel(mineItem, item))) ?? null;
}

function matchBanner(mine: Record<string, unknown>, theirs: Record<string, unknown>, score: { total?: number; max?: number; label?: string } | null): string[] {
  const mySelf = matchSelfFromProfile(mine, {
    religion: nestedName(mine.religions),
    community: nestedName(mine.communities),
  });
  const theirSelf = matchSelfFromProfile(theirs, {
    religion: nestedName(theirs.religions),
    community: nestedName(theirs.communities),
  });
  const theyAsk = hopeComparisons(theirs, mySelf, score?.total);
  const iAsk = hopeComparisons(mine, theirSelf, score?.total);
  const byKey = new Map<string, string>();
  const put = (key: string, text: string) => {
    if (!byKey.has(key)) byKey.set(key, text);
  };

  if (sameLabel(mySelf.religionName, theirSelf.religionName) && mySelf.religionName) put("religion", `Both ${mySelf.religionName}`);
  if (sameLabel(mySelf.communityName, theirSelf.communityName) && mySelf.communityName) put("community", `Same community · ${mySelf.communityName}`);
  if (sameLabel(mySelf.motherTongue, theirSelf.motherTongue) && mySelf.motherTongue) put("tongue", `Same mother tongue · ${mySelf.motherTongue}`);
  if (sameLabel(mySelf.diet, theirSelf.diet) && mySelf.diet) put("diet", `Same diet · ${mySelf.diet}`);
  if (sameLabel(mySelf.currentCity, theirSelf.currentCity) && mySelf.currentCity) put("city", `Same city · ${mySelf.currentCity}`);
  if (sameLabel(mySelf.qualification, theirSelf.qualification) && mySelf.qualification) put("education", `Same education · ${mySelf.qualification}`);

  const axes: Array<{
    key: keyof typeof theyAsk;
    label: string;
    set: (row: Record<string, unknown>) => boolean;
  }> = [
    { key: "age", label: "age", set: (row) => row.pref_age_min != null && row.pref_age_max != null },
    { key: "height", label: "height", set: (row) => row.pref_height_min != null && row.pref_height_max != null },
    { key: "marital", label: "marital status", set: (row) => hopeIsSet(row, ["pref_maritals", "pref_marital"], HOPE_ANY.marital) },
    { key: "diet", label: "diet", set: (row) => hopeIsSet(row, ["pref_diets"], HOPE_ANY.diet) },
    { key: "tongue", label: "mother tongue", set: (row) => hopeIsSet(row, ["pref_tongues"], HOPE_ANY.language) },
    { key: "religion", label: "religion", set: (row) => hopeIsSet(row, ["pref_religions"], HOPE_ANY.religion) },
    { key: "community", label: "community", set: (row) => hopeIsSet(row, ["pref_communities"], HOPE_ANY.community) },
    { key: "city", label: "city", set: (row) => hopeIsSet(row, ["pref_cities"], HOPE_ANY.city) },
    { key: "education", label: "education", set: (row) => hopeIsSet(row, ["pref_educations", "pref_education"], HOPE_ANY.education) },
    { key: "occupation", label: "work", set: (row) => hopeIsSet(row, ["pref_occupations", "pref_occupation"], HOPE_ANY.occupation) },
    { key: "income", label: "income", set: (row) => hopeIsSet(row, ["pref_incomes"], HOPE_ANY.income) },
  ];
  for (const axis of axes) {
    const youFit = axis.set(theirs) && theyAsk[axis.key]?.match === true;
    const theyFit = axis.set(mine) && iAsk[axis.key]?.match === true;
    if (youFit && theyFit) put(axis.key, `${axis.label[0].toUpperCase()}${axis.label.slice(1)} fits both of you`);
    else if (theyFit) put(axis.key, `Fits the ${axis.label} you want`);
    else if (youFit) put(axis.key, `Fits the ${axis.label} they want`);
  }
  if (earnsWell(theirs.income_band)) put("earn", "Earning well");
  if (GRADUATE_OR_ABOVE.has(textOf(theirs.qualification))) put("studied", "Well educated");
  if (textOf(theirs.physical_status) === "No disability" && !textOf(theirs.health_notes)) put("health", "Good health");
  const hobbies = hobbyLine(theirs);
  if (hobbies) put("hobbies", hobbies);
  const city = knownCity(theirs.current_city);
  if (city) put("settled", `Well settled in ${city}`);
  const sharedHobby = sharedInterest(mine, theirs);
  if (sharedHobby) put("hobby", `Same interest · ${sharedHobby}`);
  if (sameLabel(textOf(mine.family_type), textOf(theirs.family_type)) && textOf(mine.family_type)) {
    put("family", `Same family type · ${textOf(mine.family_type)}`);
  }
  if (theirs.willing_to_relocate === true || theirs.willing_to_relocate === "true") put("move", "Open to relocating");
  if (textOf(theirs.living_arrangement) === "Own house") put("house", "Lives in their own house");
  const brothers = settledLine(theirs, "brothers_count", "brothers_married_count", "brother");
  if (brothers) put("brothers", brothers);
  const sisters = settledLine(theirs, "sisters_count", "sisters_married_count", "sister");
  if (sisters) put("sisters", sisters);
  if (score?.total != null) put("kundali", `Kundali ${score.total}/${score.max ?? 36}${score.label ? ` · ${score.label}` : ""}`);
  if (byKey.has("age") && byKey.has("height")) {
    byKey.delete("age");
    byKey.delete("height");
    const rest = [...byKey.values()];
    return ["Age and height are a match", ...rest];
  }
  return [...byKey.values()];
}

export type BrowseProfileSearchParams = {
  error?: string; sent?: string; contact?: string; wa?: string; safety?: string;
  from?: string; preview?: string; returnTo?: string;
};

export async function BrowseProfileView({
  params,
  searchParams,
  editHref,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<BrowseProfileSearchParams>;
  editHref?: string;
}) {
  const { id } = await params;
  const { sent, from, preview, returnTo } = await searchParams;
  const resultsHref = from === "discover" ? discoverResultsReturnHref(returnTo) : null;
  const unavailable = (reason: ProfileUnavailableReason = "gone") => (
    <UnavailableBrowse from={from} resultsHref={resultsHref} reason={reason} />
  );
  const { supabase, user } = await getAuth();
  if (!supabase || !user) {
    const next = resultsHref ? withDiscoverResultsReturn(profileOpenHref(id, "discover"), resultsHref) : `/browse/${id}`;
    redirect(`/login?next=${encodeURIComponent(next)}`);
  }
  const me = await ensureAppUser(supabase, user);
  if (!me) redirect("/login?error=account");
  const isStaff = me.role === "service" || me.role === "admin";
  const db = createServiceClient() ?? supabase;
  let reader = isStaff ? db : supabase;

  // None of these need the profile row, so they run alongside it instead of after it.
  const early = Promise.all([
    loadWorkingMembership(db, me),
    db.from("profiles").select("*, religions(name), communities(name)").eq("created_by", me.id),
    db.from("profile_verification_cases").select("document_type, status").eq("profile_id", id),
  ]);
  const pickMine = (list: Record<string, unknown>[]) => {
    const workingId = workingProfileId(me.active_profile_id, list.map((row) => String(row.id)));
    return (
      list.find((row) => row.id === workingId) ??
      (list.length === 1
        ? list.find((row) => isListedProfileStatus(typeof row.status === "string" ? row.status : null)) ?? list[0]
        : null) ??
      null
    );
  };
  // Relationship lookups depend only on the viewer's own profile, so they also overlap the profile fetch.
  const links = early.then(([workingMembership, myList]) => {
    const viewer = pickMine((myList.data ?? []) as Record<string, unknown>[]);
    if (!viewer || String(viewer.id) === id) return null;
    const viewerId = String(viewer.id);
    return Promise.all([
      db
        .from("interests")
        .select("id, from_profile_id, to_profile_id, status, created_at, responded_at, decline_reason")
        .or(interestPairOrFilter(viewerId, id)),
      loadInterestQuota(db, me, workingMembership.access, [viewerId]),
      db
        .from("member_blocks")
        .select("blocker_profile_id")
        .or(
          `and(blocker_profile_id.eq.${viewerId},blocked_profile_id.eq.${id}),and(blocker_profile_id.eq.${id},blocked_profile_id.eq.${viewerId})`,
        )
        .limit(1),
      db.from("contact_views").select("id").eq("viewer_profile_id", viewerId).eq("viewed_profile_id", id).maybeSingle(),
      db.from("profile_shortlists").select("owner_profile_id").eq("owner_profile_id", viewerId).eq("shortlisted_profile_id", id).maybeSingle(),
      db.from("media").select("kind, status").eq("profile_id", viewerId),
    ]);
  });
  early.catch(() => undefined);
  links.catch(() => undefined);

  const loadProfileBundle = async (client: typeof reader) => {
    // Member sessions cannot read subject_mobile, so they ask for the explicit list instead of "*".
    const memberRead = client !== db;
    const joinSelect: string = memberRead ? PROFILE_COLUMNS_WITH_JOINS : "*, religions(name), communities(name)";
    const plainSelect: string = memberRead ? PROFILE_COLUMNS : "*";
    const [profileJoin, mediaRes] = await Promise.all([
      client.from("profiles").select(joinSelect).eq("id", id).maybeSingle(),
      client.from("media").select("id, kind, storage_path, status, is_primary").eq("profile_id", id).order("created_at"),
    ]);
    let row = profileJoin.data as Record<string, unknown> | null;
    if (!row) {
      const plain = await client.from("profiles").select(plainSelect).eq("id", id).maybeSingle();
      row = plain.data as Record<string, unknown> | null;
    }
    return { profile: row, media: mediaRes };
  };

  let { profile, media } = await loadProfileBundle(reader);
  if (!profile && !isStaff && db !== supabase) {
    // Member RLS can still hide listed in-review rows on some DBs; Discover already shows them.
    const { data: peek } = await db.from("profiles").select("status").eq("id", id).maybeSingle();
    const peekStatus = typeof peek?.status === "string" ? peek.status : null;
    const fallback = listedPeerOpenFallback(peekStatus);
    if (fallback === "service-open") {
      reader = db;
      ({ profile, media } = await loadProfileBundle(reader));
    } else if (fallback === "unavailable") {
      return unavailable(profileUnavailableReason(peekStatus));
    }
  }
  if (!profile) return unavailable("gone");

  const own = me.id === profile.created_by;
  // Owners get their own number back through the server key; nobody else is shown it here.
  if (own && !("subject_mobile" in profile) && db !== supabase) {
    const { data: ownMobile } = await db.from("profiles").select("subject_mobile").eq("id", id).maybeSingle();
    profile = { ...profile, subject_mobile: ownMobile?.subject_mobile ?? null };
  }
  if (!own && !isStaff && "subject_mobile" in profile) {
    profile = { ...profile, subject_mobile: null };
  }
  const staffPreview = Boolean(isStaff && !own && (preview === "1" || isStaffProfilePreview(from)));
  let viewerType: ProfileType | null = null;
  let viewerStatus: string | null = null;
  let canSend = false;
  let needMobile = false;
  let needPlan = false;
  let needQuota = false;
  let needDaily = false;
  let quotaLeft: number | null = null;
  let quotaUsed = 0;
  let quotaLimit: number | null = null;
  let dailyLeft: number | null = null;
  let awaitingReview = false;
  let needComplete = false;
  let viewerReadyPct = 0;
  let pendingEssentials = 0;
  let interestStatus: ReturnType<typeof effectiveInterestStatus> | null = null;
  let declineReason = "";
  let sentByMe = false;
  let interestFromMe = false;
  let interestCreatedAt: string | null = null;
  let interestExpiredAt: string | null = null;
  let accepted = false;
  let photoAccepted = false;
  let interestId: string | null = null;
  let kundali: ReturnType<typeof compareKundaliProfiles> = null;
  let contact: ProfileData["contact"] = undefined;
  let shortlisted = false;
  const [ownerRes, [workingMem, earlyMine, verifyCasesRes]] = await Promise.all([
    db.from("app_users").select("id, role, welcome_started_at, welcome_days, email, email_otp_verified_at").eq("id", profile.created_by).maybeSingle(),
    early,
  ]);
  const myProfilesRes = own ? { data: [] as Record<string, unknown>[], error: null } : earlyMine;
  const access = workingMem.access;
  needPlan = !access.live;
  const owner = ownerRes.data;
  if (!own && !isStaff && (!owner || myProfilesRes.error)) return unavailable();
  const mineList = (myProfilesRes.data ?? []) as Record<string, unknown>[];
  if (!own && !isStaff && mineList.length === 0) redirect("/app/profiles/new");
  const mine = pickMine(mineList);
  let chatThreadId: string | null = null;
  let chatNotes: { id: string; sender_profile_id: string; body: string; created_at: string; read_at?: string | null }[] = [];

  if (mine && String(mine.id) !== id) {
    const workingMineId = String(mine.id);
    const [interestRes, quota, blockRes, viewedRes, shortRes, mineMediaRes] = (await links)!;
    if (!isStaff && (blockRes.error || !Array.isArray(blockRes.data) || blockRes.data.length)) {
      return unavailable();
    }
    viewerType = asProfileType(mine.profile_type);
    viewerStatus = typeof mine.status === "string" ? mine.status : null;
    quotaLeft = quota.left;
    quotaUsed = quota.used;
    quotaLimit = quota.limit;
    dailyLeft = quota.dailyLeft;
    const viewerScore = completenessScore(
      completenessFromRecord(mine as Record<string, unknown>, extrasFromMedia(mineMediaRes.data ?? [], viewerEmailVerified(me))),
    );
    const complete = viewerScore.mandatoryPct === 100;
    needComplete = (!complete || mine.status === "on_hold") && !isStaff;
    viewerReadyPct = viewerScore.mandatoryPct;
    pendingEssentials = viewerScore.pendingMandatory.length;
    const live = isPublicProfileStatus(typeof mine.status === "string" ? mine.status : null);
    awaitingReview = complete && !live;
    const link = interestRowForPair(interestRes.data ?? [], workingMineId, id);
    interestStatus = link ? effectiveInterestStatus(link.status, link.created_at) : null;
    declineReason = typeof link?.decline_reason === "string" ? link.decline_reason.trim() : "";
    interestFromMe = Boolean(link && String(link.from_profile_id) === workingMineId);
    sentByMe = Boolean(
      link &&
        interestFromMe &&
        (interestStatus === "pending" || interestStatus === "accepted"),
    );
    accepted = interestStatus === "accepted";
    photoAccepted = !interestRes.error && hasAcceptedInterest(interestRes.data ?? [], String(mine.id), id);
    interestId = typeof link?.id === "string" ? link.id : null;
    interestCreatedAt = typeof link?.created_at === "string" ? link.created_at : null;
    interestExpiredAt =
      interestStatus === "expired" && typeof link?.responded_at === "string" ? link.responded_at : null;
    const counted = quota.touchedIds.includes(id) || sentByMe;
    const dailyBlocked = quota.dailyLeft === 0 && quota.left !== 0;
    needQuota = complete && !counted && !quota.canSend && !dailyBlocked;
    needDaily = complete && live && !needPlan && !counted && dailyBlocked;
    const phoneVerified = Boolean(mine.phone_otp_verified_at);
    needMobile = complete && live && !phoneVerified && !isStaff;
    canSend = Boolean(complete && live && phoneVerified && !needPlan && (quota.canSend || counted));
    kundali = compareKundaliProfiles(mine, profile);

    const mode = parseContactReleaseMode(profile.contact_release_mode);
    const viewed = viewedRes.data;
    const openedByAccept = accepted;
    const liveViewer = live || openedByAccept || isStaff;
    const received = Boolean(
      link &&
        String(link.to_profile_id) === workingMineId &&
        (interestStatus === "pending" || interestStatus === "accepted"),
    );
    const eligible = isStaff || contactMayRelease(mode, { sentByMe, accepted, received });
    contact = {
      revealed: false,
      mobile: "",
      email: "",
      locked: mode === "never",
      accepted,
      needInterest: mode === "sent_interest" && !sentByMe && !accepted && !received && !isStaff,
      received,
      needAccept: mode === "accepted_interest" && !accepted && !isStaff,
      needPlan: needPlan && !accepted,
      needComplete: !complete && !isStaff,
      awaitingReview: complete && !live && !isStaff,
      counted: sentByMe || accepted || Boolean(viewed),
      canReveal:
        complete &&
        liveViewer &&
        eligible &&
        (!needPlan || accepted) &&
        (isStaff || sentByMe || accepted || received || Boolean(viewed)),
      used: quotaUsed,
      left: quotaLeft,
      limit: quotaLimit,
    };
    shortlisted = Boolean(shortRes.data);
  } else if (own) {
    viewerType = asProfileType(profile.profile_type);
    contact = undefined;
  } else if (!own && !isStaff) {
    needComplete = true;
  }

  if (staffPreview) {
    needPlan = false;
    needComplete = false;
    canSend = false;
    contact = {
      revealed: true,
      mobile: typeof profile.subject_mobile === "string" ? profile.subject_mobile.trim() : "",
      email: typeof owner?.email === "string" ? owner.email.trim() : "",
      locked: false,
      accepted: true,
      needPlan: false,
      counted: true,
      canReveal: false,
      used: 0,
      left: null,
      limit: null,
    };
  }

  const targetType = asProfileType(profile.profile_type);
  const thread = interestThreadState(interestStatus, sentByMe || Boolean(sent));
  const linkedByInterest = thread === "sent" || thread === "received" || thread === "accepted";
  if (!own && !isStaff && mine) {
    const community = nestedName(mine.communities);
    if (
      !Array.isArray(profile.hide_from_communities) ||
      !Array.isArray(profile.hide_from_cities) ||
      (mine.community_id != null && !community) ||
      (!linkedByInterest && hiddenFromViewer(profile, {
        community,
        city: typeof mine.current_city === "string" ? mine.current_city : null,
      }))
    ) return unavailable();
  }
  const myChatId = mine && String(mine.id) !== id ? String(mine.id) : null;
  if (myChatId && linkedByInterest) {
    const [a, b] = orderedProfilePair(myChatId, id);
    const { data: chatThread } = await db.from("threads").select("id").eq("profile_a", a).eq("profile_b", b).maybeSingle();
    chatThreadId = typeof chatThread?.id === "string" ? chatThread.id : null;
    if (chatThreadId) {
      const full = await db
        .from("messages")
        .select("id, sender_profile_id, body, created_at, read_at")
        .eq("thread_id", chatThreadId)
        .order("created_at", { ascending: false })
        .limit(80);
      chatNotes = [...(full.data ?? [])].reverse();
    }
  }

  const allowed =
    own ||
    (isStaff && (me.role === "admin" || owner?.role !== "admin")) ||
    Boolean(
      targetType &&
        canViewProfile({
          viewerType,
          viewerStatus,
          targetType,
          targetStatus: typeof profile.status === "string" ? profile.status : "hidden",
          isOwner: own,
          isStaff: false,
          linkedByInterest,
          targetOwnerIsAdmin: owner?.role === "admin",
          viewerIsAdmin: me.role === "admin",
        }),
    );
  if (!allowed) {
    return unavailable(
      profileUnavailableReason(typeof profile.status === "string" ? profile.status : null),
    );
  }
  // Fresh contact edits wait for desk; peers still open the rest of the profile while status is pending_review.
  if (!own && !isStaff && !isPublicProfileStatus(typeof profile.status === "string" ? profile.status : null)) {
    contact = undefined;
  }

  const trackView = !isStaff && !staffPreview && !own && Boolean(mine) && String(mine!.id) !== id;

  const mediaRows = media.error ? [] : (media.data ?? []);
  const mayReviewMedia = own || isStaff;
  const showAlbum = discoverPhotosVisible({
    own,
    staff: isStaff,
    hideUntilAccept: profile.hide_photo_until_accept,
    accepted: photoAccepted,
  });
  const sortedPhotos = mediaRows
    .filter((m) => m.kind === "photo")
    .sort((a, b) => Number(Boolean((b as { is_primary?: boolean }).is_primary)) - Number(Boolean((a as { is_primary?: boolean }).is_primary)));
  // Peers may open under-review profiles; only approved photo/video show until desk clears pending media.
  const photos = showAlbum
    ? sortedPhotos.filter((row) => (mayReviewMedia ? row.status !== "rejected" : row.status === "approved"))
    : [];
  const videos = showAlbum
    ? mediaRows.filter((row) => row.kind === "video" && (mayReviewMedia || row.status === "approved"))
    : [];
  const videoHeld =
    !own &&
    !isStaff &&
    !showAlbum &&
    mediaRows.some((row) => row.kind === "video" && row.status === "approved");
  const voices = showAlbum
    ? mediaRows.filter((m) => m.kind === "audio" && (mayReviewMedia ? m.status !== "rejected" : m.status === "approved" || !m.status))
    : [];

  const dobText = typeof profile.date_of_birth === "string" ? profile.date_of_birth : "";
  const age = dobText ? (ageFromDob(dobText)?.years ?? null) : null;
  const place = [profile.current_city, profile.current_state].filter((v) => typeof v === "string" && v).join(", ");
  const about = aboutPlainText(typeof profile.about === "string" ? profile.about : null) || null;
  const familyAbout = aboutPlainText(typeof profile.siblings_note === "string" ? profile.siblings_note : null) || null;
  const lastSeen = lastOnlineLine(
    typeof profile.last_seen_at === "string" ? profile.last_seen_at : null,
    asProfileType(profile.profile_type) ?? undefined,
  );
  const memberCode = typeof profile.member_code === "string" ? profile.member_code : undefined;

  const yesNo = (value: unknown) => {
    if (value === true || value === "true") return "Yes";
    if (value === false || value === "false") return "No";
    return dash(value);
  };

  const marital = maritalLabel(typeof profile.marital_status === "string" ? profile.marital_status : "") || "";
  const spokenList = languagesKnown(profile);
  const spoken = spokenList.join(", ");
  const langSkip = new Set(
    [...spokenList, ...(hasValue(profile.mother_tongue) ? [dash(profile.mother_tongue)] : []), ...MOTHER_TONGUES].map((item) =>
      item.toLowerCase(),
    ),
  );
  const hobbies = asStringList(profile.hobby_list)
    .filter((item) => !langSkip.has(item.toLowerCase()))
    .join(", ");
  const liveNow = placeLine(profile.current_city, profile.current_state, profile.current_country);
  const bornOn = formatDob(profile.date_of_birth);
  const bornAt = birthTimeLabel(profile.birth_time);
  const who = asProfileType(profile.profile_type) === "vadhu" ? "She" : asProfileType(profile.profile_type) === "vara" ? "He" : "This member";
  const religion = nestedName(profile.religions);
  const community = nestedName(profile.communities);

  const details = [
    {
      icon: "✦",
      title: "Personal",
      wide: true,
      lines: linesOf(
        (() => {
          const bits: string[] = [];
          if (age != null) bits.push(`${age} years old`);
          if (profile.height_cm) bits.push(`${profile.height_cm} cm tall`);
          const head = bits.length ? `${who} is ${bits.join(", ")}` : null;
          const faith = religion && community
            ? `**${religion}**, and belongs to the **${community}** community`
            : religion
              ? `**${religion}**`
              : community
                ? `belongs to the **${community}** community`
                : null;
          if (head && faith) return faith.startsWith("belongs") ? `${head} and ${faith}` : `${head}, ${faith}`;
          if (head) return head;
          if (faith) return faith.startsWith("belongs") ? `${who} ${faith}` : `${who} is ${faith}`;
          return null;
        })(),
        [
          liveNow ? `${who} now lives in ${liveNow}` : null,
          yesNo(profile.willing_to_relocate) === "Yes"
            ? `${who} is open to relocating`
            : yesNo(profile.willing_to_relocate) === "No"
              ? `${who} is not looking to relocate`
              : null,
          grewUpSentence(who, profile.grew_up_in, profile.native_country, profile.current_country),
        ]
          .filter(Boolean)
          .join(". ") || null,
      ),
      items: factsOf(
        fact("Mother tongue", profile.mother_tongue),
        spoken ? { k: "Languages known", v: spoken } : null,
        fact("Marital status", marital),
        maritalAsksChildren(typeof profile.marital_status === "string" ? profile.marital_status : "")
          && profile.children_count != null
          ? fact("Children", String(profile.children_count))
          : null,
        fact("Diet", profile.diet),
        fact("Blood group", profile.blood_group),
        fact("Disability", profile.physical_status),
        fact("Health", profile.health_notes),
        hobbies ? { k: "Hobbies", v: hobbies } : null,
        fact("Sub-community", profile.sub_community),
        fact("Gothra", profile.gotra),
        fact("Kuladevata", profile.kuladevata),
        fact("Living arrangement", profile.living_arrangement),
        fact("Residency status", profile.citizenship),
        fact("Pin code", profile.pin_code),
      ),
      note: about,
    },
    {
      icon: "◎",
      title: "Education & work",
      lines: linesOf(
        hasValue(profile.qualification) && hasValue(profile.college_name)
          ? `${who} completed **${dash(profile.qualification)}** from ${dash(profile.college_name)}`
          : hasValue(profile.qualification)
            ? `${who} completed **${dash(profile.qualification)}**`
            : hasValue(profile.college_name)
              ? `${who} studied at ${dash(profile.college_name)}`
              : null,
        workSentence(who, profile),
      ),
      items: factsOf(
        fact("Income", profile.income_band),
        fact("Settle abroad", profile.settle_abroad),
        fact("Ambition", profile.future_ambition),
      ),
    },
    {
      icon: "⌂",
      title: "Family",
      lines: linesOf(
        hasValue(profile.family_type) && hasValue(profile.family_location)
          ? `This is a **${asRole(profile.family_type)}** family living in ${dash(profile.family_location)}`
          : hasValue(profile.family_type)
            ? `This is a **${asRole(profile.family_type)}** family`
            : hasValue(profile.family_location)
              ? `The family lives in ${dash(profile.family_location)}`
              : null,
        [parentSentence(profile.father_name, profile.father_occupation, "Father"), parentSentence(profile.mother_name, profile.mother_occupation, "Mother")]
          .filter(Boolean)
          .join(". ") || null,
        siblingPair(profile.brothers_count, profile.brothers_married_count, profile.sisters_count, profile.sisters_married_count),
      ),
      items: factsOf(fact("Family living standard", profile.family_status)),
      note: familyAbout,
    },
    {
      icon: "☽",
      title: "Kundali",
      wide: true,
      lines: linesOf(
        bornOn && hasValue(profile.birth_city) && bornAt
          ? `Date of birth is **${bornOn}**, born in ${dash(profile.birth_city)} at **${bornAt}**`
          : bornOn && hasValue(profile.birth_city)
            ? `Date of birth is **${bornOn}**, born in ${dash(profile.birth_city)}`
            : bornOn && bornAt
              ? `Date of birth is **${bornOn}**, time of birth **${bornAt}**`
              : bornOn
                ? `Date of birth is **${bornOn}**`
                : hasValue(profile.birth_city) && bornAt
                  ? `Born in ${dash(profile.birth_city)} at **${bornAt}**`
                  : hasValue(profile.birth_city)
                    ? `Born in ${dash(profile.birth_city)}`
                    : bornAt
                      ? `Time of birth is **${bornAt}**`
                      : null,
      ),
      items: factsOf(
        fact("Rashi", profile.rashi),
        fact("Lagna", profile.lagna),
        hasValue(profile.nakshatra) && hasValue(profile.nakshatra_pada)
          ? { k: "Nakshatra", v: `${dash(profile.nakshatra)}, pada ${dash(profile.nakshatra_pada)}` }
          : hasValue(profile.nakshatra)
            ? fact("Nakshatra", profile.nakshatra)
            : hasValue(profile.nakshatra_pada)
              ? { k: "Nakshatra", v: `Pada ${dash(profile.nakshatra_pada)}` }
              : null,
        fact("Gana", profile.gana),
        fact("Yoni", profile.yoni_animal),
        fact("Mangalik", profile.manglik),
      ),
      match:
        kundali?.parts?.length
          ? {
              total: kundali.total,
              max: kundali.max,
              label: kundali.label,
              summary: kundali.summary,
              parts: kundali.parts,
            }
          : null,
    },
  ].filter((group) => group.lines.length || group.items.length || group.note || group.match);

  const licenceLocked = !own && !isStaff && !staffPreview && access.lapsed && !accepted;
  const showFullDetails =
    detailsVisible({
      own,
      staff: isStaff,
      hideUntilAccept: profile.hide_details_until_accept as boolean | null | undefined,
      accepted,
    }) && !licenceLocked;
  const personal = details.find((group) => group.title === "Personal");
  const education = details.find((group) => group.title === "Education & work");
  const family = details.find((group) => group.title === "Family");
  const kundaliGroup = details.find((group) => group.title === "Kundali");
  // Incomplete viewers must not receive full biodata / prefs even if the target keeps details public.
  const revealDetails = showFullDetails && !needComplete;
  const lockedDetails = revealDetails
    ? details
    : [
        {
          icon: "✦",
          title: "Personal",
          wide: true,
          lines: linesOf(
            age != null ? `${who} is ${age} years old` : null,
            liveNow ? `${who} now lives in ${liveNow}` : null,
          ),
          items: factsOf(
            religion ? { k: "Religion", v: religion } : null,
            community ? { k: "Community", v: community } : null,
            profile.height_cm ? lockFact("Height") : null,
            hasValue(profile.willing_to_relocate) ? lockFact("Open to relocating") : null,
            hasValue(profile.grew_up_in) || hasValue(profile.native_country) ? lockFact("Grew up") : null,
            ...(personal?.items ?? []).map((item) => lockFact(item.k)),
            about ? lockFact("Introduction") : null,
          ),
          note: null,
        },
        {
          icon: "◎",
          title: "Education & work",
          lines: [],
          items: factsOf(
            hasValue(profile.qualification) || hasValue(profile.college_name) ? lockFact("Education") : null,
            hasValue(profile.occupation) || hasValue(profile.employer_name) || hasValue(profile.employed_in) ? lockFact("Work") : null,
            ...(education?.items ?? []).map((item) => lockFact(item.k)),
          ),
          note: null,
        },
        {
          icon: "⌂",
          title: "Family",
          lines: [],
          items: factsOf(
            hasValue(profile.family_type) || hasValue(profile.family_location) ? lockFact("Family") : null,
            hasValue(profile.father_name) || hasValue(profile.father_occupation) || hasValue(profile.mother_name) || hasValue(profile.mother_occupation)
              ? lockFact("Parents")
              : null,
            siblingPair(profile.brothers_count, profile.brothers_married_count, profile.sisters_count, profile.sisters_married_count)
              ? lockFact("Brothers and sisters")
              : null,
            ...(family?.items ?? []).map((item) => lockFact(item.k)),
            familyAbout ? lockFact("Family note") : null,
          ),
          note: null,
        },
        {
          icon: "☽",
          title: "Kundali",
          wide: true,
          lines: [],
          items: factsOf(
            bornOn || hasValue(profile.birth_city) || bornAt ? lockFact("Birth details") : null,
            ...(kundaliGroup?.items ?? []).map((item) => lockFact(item.k)),
          ),
          note: null,
        },
      ].filter((group) => group.lines.length || group.items.length);

  const theyAsk =
    !own && mine
      ? hopeComparisons(
          profile,
          matchSelfFromProfile(mine, {
            religion: nestedName(mine.religions),
            community: nestedName(mine.communities),
          }),
          kundali?.total,
        )
      : null;
  const hopeKey = {
    Age: "age",
    Height: "height",
    "Marital status": "marital",
    "Mother tongue": "tongue",
    Religion: "religion",
    Community: "community",
    Country: "country",
    State: "state",
    City: "city",
    Education: "education",
    Occupation: "occupation",
    Income: "income",
    Diet: "diet",
    Horoscope: "horoscope",
  } as const;
  const hope = [
    { k: "Age", v: profile.pref_age_min && profile.pref_age_max ? `${profile.pref_age_min}–${profile.pref_age_max}` : "Any age" },
    { k: "Height", v: profile.pref_height_min && profile.pref_height_max ? `${profile.pref_height_min}–${profile.pref_height_max} cm` : "Any height" },
    {
      k: "Marital status",
      v: hopeDisplay(
        hopeValues(profile, "pref_maritals").map((value) => maritalLabel(value) || value),
        "Any",
      ),
    },
    { k: "Mother tongue", v: hopeDisplay(hopeValues(profile, "pref_tongues"), "Any") },
    { k: "Religion", v: hopeDisplay(hopeValues(profile, "pref_religions"), "Any") },
    {
      k: "Community",
      // Choosing "Any community" on purpose is a promise to consider every community; leaving it blank is not.
      v: hopeValues(profile, "pref_communities").some((value) => /^any\b/i.test(value))
        ? "Any (Caste no bar)"
        : hopeDisplay(hopeValues(profile, "pref_communities"), "Any"),
    },
    { k: "Country", v: hopeDisplay(hopeValues(profile, "pref_countries"), "Any") },
    { k: "State", v: hopeDisplay(hopeValues(profile, "pref_states"), "Any") },
    { k: "City", v: hopeDisplay(hopeValues(profile, "pref_cities"), "Any") },
    { k: "Education", v: hopeDisplay(hopeValues(profile, "pref_educations"), "Any") },
    { k: "Occupation", v: hopeDisplay(hopeValues(profile, "pref_occupations"), "Any") },
    { k: "Income", v: hopeDisplay(hopeValues(profile, "pref_incomes"), "Any") },
    { k: "Diet", v: hopeDisplay(hopeValues(profile, "pref_diets"), "Any") },
    {
      k: "Horoscope",
      v:
        staffPreview || kundali?.total == null
          ? hopeValues(profile, "pref_horoscope")[0] || "Does not matter"
          : `${kundali.total}/${kundali.max ?? 36}`,
    },
  ].map((item) => ({
    ...item,
    lock: !revealDetails && !own && !isStaff && !staffPreview,
    fit:
      staffPreview || !theyAsk || !revealDetails
        ? null
        : theyAsk[hopeKey[item.k as keyof typeof hopeKey]]?.match ?? null,
  }));
  const fitScore = theyAsk ? preferenceFitScore(Object.values(theyAsk)) : null;

  const photoUrls = photos.map((p) => publicMediaUrl(p.storage_path)).filter((url): url is string => Boolean(url));
  const videoUrls = videos.map((v) => publicMediaUrl(v.storage_path)).filter((url): url is string => Boolean(url));
  const voiceUrls = voices.map((v) => publicMediaUrl(v.storage_path)).filter((url): url is string => Boolean(url));

  const headline = profileHeadline(profile.subject_full_name, profile.surname);
  const mediaSubmitted = (row?: { status?: string | null } | null) =>
    Boolean(row && row.status !== "rejected");
  const mediaReady = (row?: { status?: string | null } | null) =>
    Boolean(row && (row.status === "approved" || !row.status));
  const aboutReady = aboutPlainText(typeof profile.about === "string" ? profile.about : "").length >= ABOUT_MIN;
  const readiness = own
    ? completenessScore(
        completenessFromRecord(profile as Record<string, unknown>, {
          hasApprovedPhoto: sortedPhotos.some((row) => mediaSubmitted(row)),
          hasVideo: videos.some((row) => mediaSubmitted(row)),
          hasAudio: voices.some((row) => mediaSubmitted(row)),
          photoInReview:
            sortedPhotos.some((row) => mediaSubmitted(row)) && !sortedPhotos.some((row) => mediaReady(row)),
          photoNotAccepted: sortedPhotos.length > 0 && sortedPhotos.every((row) => row.status === "rejected"),
          introInReview:
            !aboutReady &&
            [...videos, ...voices].some((row) => mediaSubmitted(row)) &&
            ![...videos, ...voices].some((row) => mediaReady(row)),
          introNotAccepted:
            !aboutReady &&
            [...videos, ...voices].length > 0 &&
            ![...videos, ...voices].some((row) => mediaSubmitted(row)),
          emailOtpVerified: Boolean(me.email_otp_verified_at || me.email),
          smsOtpRequired: smsOtpRequiredFromEnv(),
        }),
      )
    : null;
  const leave = profileLeaveTarget(from);
  const props: ProfileData = {
    id: String(profile.id),
    // Own profile always offers Close back to Home (any listing status).
    closeHref: own ? "/" : (resultsHref ?? leave.href),
    // Soft peek shows "Close"; after lock/unlock the full page must keep the same word.
    // returnTo still drives the href so Discover results are restored.
    closeLabel: own ? "Close" : leave.label,
    name: headline.name,
    surname: headline.surname,
    creator: profileCreatorInfo(profile.creator_relationship),
    age,
    place,
    lastSeen: isStaff ? lastSeen : own || profile.hide_last_seen ? null : lastSeen,
    photos,
    photoUrl: photoUrls[0] ?? null,
    photoUrls,
    photoHeld: !own && !showAlbum && profile.hide_photo_until_accept !== false,
    photoNote: own && profile.hide_photo_until_accept !== false ? "Photos and video stay hidden until you accept an interest." : null,
    videoHeld,
    videoUrls,
    voiceUrls,
    memberCode,
    profileType: asProfileType(profile.profile_type),
    house: owner?.role === "admin" ? "admin" : owner?.role === "service" ? "staff" : undefined,
    shortlisted: staffPreview ? false : shortlisted,
    own,
    listingStatus: typeof profile.status === "string" ? profile.status : "draft",
    preview: staffPreview,
    editHref: staffPreview ? undefined : editHref,
    user,
    kundali: staffPreview || !revealDetails ? null : kundali,
    kundaliHeld: !staffPreview && !revealDetails && kundali?.total != null,
    kundaliUnavailable: Boolean(!own && !isStaff && mine && revealDetails && !kundali),
    kundaliUnavailableLabel:
      !own && !isStaff && mine && revealDetails && !kundali
        ? kundaliUnavailableLabel(mine, profile)
        : null,
    interestId: staffPreview ? null : interestId,
    thread: staffPreview ? "none" : thread,
    outcome:
      staffPreview || (interestStatus !== "declined" && interestStatus !== "expired" && interestStatus !== "deleted")
        ? null
        : interestStatus,
    outcomeNote: staffPreview
      ? null
      : interestStatus === "declined"
        ? interestFromMe
          ? declineReason
            ? `Declined your request. ${declineReason}`
            : "Declined your request."
          : "You declined this request."
        : interestStatus === "expired" && interestCreatedAt
          ? interestExpiredOutcomeNote({
              sentByMe: interestFromMe,
              createdAt: interestCreatedAt,
              expiredAt: interestExpiredAt,
            })
          : interestStatus === "expired"
            ? "This interest expired with no reply. You can send the request again."
          : interestStatus === "deleted"
            ? "This request is closed."
            : null,
    canSend: staffPreview ? false : canSend,
    needMobile: staffPreview ? false : needMobile,
    needPlan: needPlan && !accepted,
    planLapsed: access.lapsed && !accepted,
    needQuota,
    needDaily,
    quotaUsed,
    quotaLimit,
    dailyLeft,
    daysLeft: access.daysLeft,
    accessKind: access.kind,
    awaitingReview,
    // Soft notice only — does not lock the profile for peers (pending media is filtered above).
    targetAwaitingReview: !own && !isStaff && typeof profile.status === "string" && profile.status === "pending_review",
    needComplete,
    viewerReadyPct,
    pendingEssentials,
    quotaLeft,
    contact,
    finishHref: "/app/profiles/" + (mine?.id || me.active_profile_id || ""),
    readiness,
    mobileConfirmed: Boolean(profile.phone_otp_verified_at),
    mobileNumber: typeof profile.subject_mobile === "string" ? profile.subject_mobile : "",
    verify: verificationMarks({
      mobile: Boolean(profile.phone_otp_verified_at),
      email: viewerEmailVerified({
        email: typeof owner?.email === "string" ? owner.email : own ? me.email : null,
        email_otp_verified_at:
          typeof owner?.email_otp_verified_at === "string"
            ? owner.email_otp_verified_at
            : own
              ? me.email_otp_verified_at
              : null,
      }),
      cases: verifyCasesRes.data ?? [],
    }),
    details: lockedDetails,
    matches: staffPreview || own || !mine || !revealDetails ? [] : matchBanner(mine, profile, kundali),
    hope: revealDetails ? hope : hope.map((item) => ({ k: item.k, v: "", lock: true, fit: null })),
    fitScore: staffPreview || !revealDetails ? null : fitScore,
    chat: staffPreview
      ? undefined
      : {
          myProfileId: myChatId,
          threadId: chatThreadId,
          notes: chatNotes,
          live: access.live || accepted,
          name: displayFirstName(typeof profile.subject_full_name === "string" ? profile.subject_full_name : "Match"),
          photo: photoUrls[0] ?? null,
          seen: lastSeen,
        },
  };

  return (
    <div className="browse-profile-view">
      <ProfileRedesign {...props} />
      {trackView ? <ProfileViewBeacon profileId={id} /> : null}
    </div>
  );
}
