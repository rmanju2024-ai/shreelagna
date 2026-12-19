import { pickPrimaryPhotoMap } from "@/lib/match/inbox-card";
import { discoverPhotosVisible } from "@/lib/match/photo-privacy";
import { discoverFiltersPayload, type BrowseFilters } from "@/lib/match/browse-filters";
import { MAX_PHOTOS_PER_PROFILE } from "@/lib/profile/caps";

export const BROWSE_PROFILE_SELECT_STAR: string = "*, religions(name), communities(name)";
export const LOOK_PROFILE_SELECT =
  "id, created_by, created_at, profile_type, status, is_complete, member_code, subject_full_name, surname, hide_last_seen, last_seen_at, date_of_birth, height_cm, marital_status, diet, qualification, occupation, income_band, employed_in, employer_name, current_country, current_state, current_city, native_state, native_country, birth_city, birth_time, college_name, hobbies, about, pref_notes, pref_age_min, pref_age_max, brothers_count, sisters_count, father_occupation, mother_occupation, family_status, family_location, physical_status, living_arrangement, community_id, prefer_not_community, subject_mobile, phone_otp_verified_at, religions(name), communities(name)";
/** Working-profile fields Discover ranking and gates actually read. */
export const DISCOVER_MINE_SELECT =
  "id, profile_type, status, is_complete, phone_otp_verified_at, date_of_birth, height_cm, marital_status, diet, mother_tongue, qualification, occupation, employed_in, income_band, current_country, current_state, current_city, native_country, native_state, native_city, birth_time, rashi, nakshatra, gana, yoni_animal, manglik, pref_age_min, pref_age_max, pref_height_min, pref_height_max, pref_maritals, pref_marital, pref_diets, pref_tongues, pref_religions, pref_communities, pref_countries, pref_country, pref_states, pref_state, pref_cities, pref_educations, pref_education, pref_occupations, pref_occupation, pref_employed, pref_incomes, pref_community_mode, religions(name), communities(name)";

export const DISCOVER_PAGE_SIZE = 10;
export const DISCOVER_FEED_LIMIT = 10;
/** Keep Discover payloads small — feed only needs a bounded sample to rank. */
export const DISCOVER_BATCH_SIZE = 48;
/** View all pulls bigger pages (the RPC allows up to 100) so a deep scan needs fewer round trips. */
export const DISCOVER_SCAN_BATCH_SIZE = 100;
/** View all ranks at most this many RPC batches (not the whole catalogue). */
export const DISCOVER_SCAN_MAX_BATCHES = 10;
/** Most profiles View all ranks in the app; beyond this, use Advanced filter (database paging). */
export const DISCOVER_VIEW_ALL_CAP = DISCOVER_SCAN_BATCH_SIZE * DISCOVER_SCAN_MAX_BATCHES;
/** Matches discover_page exact-mode max_rows — deep OFFSET stays bounded at ~100k scale. */
export const DISCOVER_EXACT_MAX_ROWS = 1000;

export type DiscoverPageInfo = {
  total: number;
  page: number;
  pageSize: number;
  /** The scan stopped at its cap, so total is a lower bound. */
  more?: boolean;
  /** Categories whose count is only a lower bound (their scan hit the cap). */
  inexact?: import("@/lib/match/browse-match").BrowseView[];
  /** Server-paged tab: one page per request, total is exact. */
  paged?: boolean;
  /** The database counted every eligible profile, so total is exact (not a lower bound). */
  exact?: boolean;
  /** Only this many of the total can be paged through; the rest is reached by narrowing with Filter. */
  browseCap?: number;
};
export type DiscoverFeedInfo = {
  sampled: number;
  counts?: Partial<Record<import("@/lib/match/browse-match").BrowseView, number>>;
  /** Tabs counted from a full sample only, so their number is a lower bound. */
  inexact?: import("@/lib/match/browse-match").BrowseView[];
  /** Every ranked profile id per category, so swiping can cover more than the 10 shown. */
  trails?: Partial<Record<import("@/lib/match/browse-match").BrowseView, string[]>>;
};
export type DiscoverRow = Record<string, unknown> & { id: string; created_at: string };
export type DiscoverRpc = (name: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: unknown }>;

function object(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function isDiscoverRow(value: unknown): value is DiscoverRow {
  const row = object(value);
  return typeof row?.id === "string" && typeof row.created_at === "string";
}

export function parseDiscoverPage(value: string | string[] | undefined): number {
  const raw = Array.isArray(value) ? value[0] : value;
  const number = raw && /^\d+$/.test(raw) ? Number(raw) : 1;
  return Number.isSafeInteger(number) ? Math.min(2_147_483_647, Math.max(1, number)) : 1;
}

export function discoverPageInfo(total: number, requested: number): DiscoverPageInfo {
  return {
    total,
    page: Math.min(requested, Math.max(1, Math.ceil(total / DISCOVER_PAGE_SIZE))),
    pageSize: DISCOVER_PAGE_SIZE,
  };
}

/** Custom search uses the database's bounded filtered count and page. */
export async function loadDiscoverCustom(
  rpc: DiscoverRpc,
  mine: string,
  filters: BrowseFilters,
  page: number,
): Promise<{ rows: DiscoverRow[]; info: DiscoverPageInfo } | null> {
  const cappedPage = Math.min(page, Math.max(1, Math.ceil(DISCOVER_EXACT_MAX_ROWS / DISCOVER_PAGE_SIZE)));
  const { data, error } = await rpc("discover_page", {
    p_mine: mine, p_filters: discoverFiltersPayload(filters), p_page: cappedPage, p_limit: DISCOVER_PAGE_SIZE, p_exact: true,
  });
  const result = object(data);
  const rows = result?.rows;
  const total = result?.total;
  if (error || !Array.isArray(rows) || !rows.every(isDiscoverRow)
    || typeof total !== "number" || !Number.isSafeInteger(total) || total < 0) return null;
  const listed = rows.slice(0, DISCOVER_PAGE_SIZE);
  const safeTotal = Math.max(total, listed.length);
  return { rows: listed, info: discoverPageInfo(safeTotal, page) };
}

/**
 * One bounded sample for the feed; keyset batches for app-ranked View all.
 * `capped` means View all stopped before the end, so more eligible rows exist.
 */
export async function scanDiscover(
  rpc: DiscoverRpc,
  mine: string,
  scanAll: boolean,
  visit: (rows: DiscoverRow[]) => void,
  filters?: Record<string, unknown>,
): Promise<{ ok: boolean; capped: boolean }> {
  let after: DiscoverRow | undefined;
  let batches = 0;
  const size = scanAll ? DISCOVER_SCAN_BATCH_SIZE : DISCOVER_BATCH_SIZE;
  const extra = filters ? { p_filters: filters } : {};
  const fetchBatch = async (args: Record<string, unknown>) => {
    const { data, error } = (await rpc("discover_page", { p_mine: mine, p_limit: size, ...extra, ...args })) ?? {};
    const rows = object(data)?.rows;
    return !error && Array.isArray(rows) && rows.length <= size && rows.every(isDiscoverRow) ? rows : null;
  };
  if (scanAll) {
    // Page 1, then the remaining pages together. If the database ignores p_page (older schema),
    // page 2 repeats page 1 and the sequential keyset loop below takes over.
    const first = await fetchBatch({});
    if (!first) return { ok: false, capped: false };
    visit(first);
    batches = 1;
    if (first.length < size) return { ok: true, capped: false };
    const probe = await fetchBatch({ p_page: 2 });
    if (!probe) return { ok: false, capped: false };
    const seen = new Set(first.map((row) => row.id));
    if (probe.length && !probe.some((row) => seen.has(row.id))) {
      visit(probe);
      if (probe.length < size) return { ok: true, capped: false };
      const rest = await Promise.all(
        Array.from({ length: DISCOVER_SCAN_MAX_BATCHES - 2 }, (_, i) => fetchBatch({ p_page: i + 3 })),
      );
      if (rest.some((rows) => !rows)) return { ok: false, capped: false };
      for (const rows of rest) {
        visit(rows!);
        if (rows!.length < size) return { ok: true, capped: false };
      }
      return { ok: true, capped: true };
    }
    batches = 2;
    after = first.at(-1);
  }
  do {
    const { data, error } = await rpc("discover_page", {
      p_mine: mine, p_limit: size,
      ...(filters ? { p_filters: filters } : {}),
      ...(after ? { p_after_created: after.created_at, p_after_id: after.id } : {}),
    });
    const rows = object(data)?.rows;
    if (error || !Array.isArray(rows) || rows.length > size || !rows.every(isDiscoverRow)) return { ok: false, capped: false };
    if (after && rows.some((row) => row.id === after?.id)) return { ok: false, capped: false };
    visit(rows);
    batches += 1;
    if (!scanAll || rows.length < size) return { ok: true, capped: false };
    if (batches >= DISCOVER_SCAN_MAX_BATCHES) return { ok: true, capped: true };
    after = rows.at(-1);
  } while (after);
  return { ok: false, capped: false };
}

export async function loadDiscoverCandidates(
  rpc: DiscoverRpc,
  mine: string,
  scanAll: boolean,
  visit: (rows: DiscoverRow[]) => void,
): Promise<boolean> {
  return (await scanDiscover(rpc, mine, scanAll, visit)).ok;
}

/** No fallback: missing privacy decisions or paths never unlock a Discover card. */
export async function loadDiscoverPhotos(rpc: DiscoverRpc, mine: string, ids: string[]): Promise<Map<string, string[]>> {
  const result = new Map<string, string[]>();
  if (!ids.length) return result;
  const { data, error } = await rpc("discover_photos", { p_mine: mine, p_ids: ids });
  if (error || !Array.isArray(data)) return result;
  const requested = new Set(ids);
  for (const raw of data) {
    const row = object(raw);
    if (typeof row?.id !== "string" || !requested.has(row.id)) continue;
    if (typeof row.accepted !== "boolean"
      || !discoverPhotosVisible({ hideUntilAccept: row.hideUntilAccept, accepted: row.accepted })) continue;
    if (!Array.isArray(row.paths) || !row.paths.every((path) => typeof path === "string" && path.trim())) continue;
    result.set(row.id, [...new Set<string>(row.paths)].slice(0, MAX_PHOTOS_PER_PROFILE));
  }
  return result;
}

type PhotoRow = { profile_id: string; storage_path: string | null; is_primary?: boolean | null; error?: unknown };

/** Staff review only; never use this to load member-facing Discover media. */
export async function loadBrowsePhotoMap(db: unknown, ids: string[]): Promise<Map<string, string>> {
  if (!ids.length) return new Map();
  const client = db as {
    from: (table: string) => {
      select: (cols: string) => {
        eq: (col: string, value: string | boolean) => {
          eq: (col: string, value: string | boolean) => {
            in: (col: string, values: string[]) => Promise<PhotoRow[] | { data: PhotoRow[] | null; error: unknown }>;
          };
          in: (col: string, values: string[]) => {
            order: (col: string) => Promise<{ data: PhotoRow[] | null; error: unknown }>;
          } & Promise<{ data: PhotoRow[] | null; error: unknown }>;
        };
      };
    };
  };

  const primary = (await client
    .from("media")
    .select("profile_id, storage_path, is_primary")
    .eq("kind", "photo")
    .eq("is_primary", true)
    .in("profile_id", ids)) as { data: PhotoRow[] | null; error: unknown };

  const map = pickPrimaryPhotoMap(primary.error ? [] : (primary.data ?? []));
  const missing = ids.filter((id) => !map.has(id));
  if (!missing.length) return map;

  const fallback = (await client
    .from("media")
    .select("profile_id, storage_path, created_at, is_primary")
    .eq("kind", "photo")
    .in("profile_id", missing)
    .order("created_at")) as { data: PhotoRow[] | null; error: unknown };

  const rest = fallback.error
    ? ((((await client
        .from("media")
        .select("profile_id, storage_path")
        .eq("kind", "photo")
        .in("profile_id", missing)) as { data: PhotoRow[] | null }).data) ?? [])
    : (fallback.data ?? []);

  return pickPrimaryPhotoMap([
    ...[...map.entries()].map(([profile_id, storage_path]) => ({
      profile_id,
      storage_path,
      is_primary: true,
    })),
    ...rest,
  ]);
}
