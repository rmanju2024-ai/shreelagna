import { citiesNearestFirst, kmApart, nearbyLabel } from "@/lib/geo/city-distance";
import type { BrowseView } from "@/lib/match/browse-match";
import { discoverPageInfo, type DiscoverRow, type DiscoverRpc } from "@/lib/match/browse-query";
import { hopeValues } from "@/lib/profile/multi-values";

/** Tabs the database counts and lists itself (migration 129). "custom" is All profiles. */
export const SQL_TABS = ["smart", "new", "nearby", "community", "active", "open"] as const;
export type SqlTab = (typeof SQL_TABS)[number];
export const COUNT_TABS = [...SQL_TABS, "custom"] as const;

export const NEW_DAYS = 30;
export const ACTIVE_DAYS = 7;
export const TAB_BROWSE_CAP = 1000;
const DAY = 86_400_000;
/** Profiles per first page of each tab, and ids kept per tab for swiping beyond them. */
export const HOME_PER_TAB = 10;
export const HOME_TRAIL = 100;

export type TabHome = {
  counts: Partial<Record<BrowseView, number>>;
  ids: Partial<Record<BrowseView, string[]>>;
  shown: Partial<Record<BrowseView, string[]>>;
  rows: Map<string, DiscoverRow>;
};

export type TabPage = { total: number; page: number; ids: string[]; rows: Map<string, DiscoverRow> };

/** Until migration 129 is applied the functions do not exist; remember that briefly instead of asking every request. */
const MISSING_MS = 60_000;
let missingUntil = 0;

function noteMissing(error: unknown) {
  const e = object(error);
  const text = `${e?.code ?? ""} ${e?.message ?? ""}`;
  if (/PGRST202|42883|could not find the function|does not exist/i.test(text)) missingUntil = Date.now() + MISSING_MS;
}

/** Test hook. */
export function resetTabAvailability() {
  missingUntil = 0;
  countCache.clear();
}

function object(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function isRow(value: unknown): value is DiscoverRow {
  const row = object(value);
  return typeof row?.id === "string" && typeof row.created_at === "string";
}

function idList(value: unknown): string[] | null {
  return Array.isArray(value) && value.every((item) => typeof item === "string") ? value as string[] : null;
}

function rowMap(value: unknown): Map<string, DiscoverRow> | null {
  if (!Array.isArray(value) || !value.every(isRow)) return null;
  return new Map(value.map((row) => [row.id, row]));
}

/** Lower-cased city names within 100 km, nearest first. Empty when the member has no city. */
export function nearCities(mine: Record<string, unknown>): string[] {
  const city = typeof mine.current_city === "string" ? mine.current_city.trim() : "";
  const state = typeof mine.current_state === "string" ? mine.current_state.trim() : "";
  return city ? citiesNearestFirst(city, undefined, state || null) : [];
}

/** Exact counts plus the first page of every tab. Null when the database function is missing or errors. */
export async function loadTabHome(
  rpc: DiscoverRpc,
  mineId: string,
  near: string[],
  perTab = HOME_PER_TAB,
  trail = HOME_TRAIL,
): Promise<TabHome | null> {
  if (Date.now() < missingUntil) return null;
  let response: Awaited<ReturnType<DiscoverRpc>>;
  try {
    response = await rpc("discover_tab_home", { p_mine: mineId, p_near: near, p_per_tab: perTab, p_trail: trail });
  } catch {
    return null;
  }
  const data = object(response?.data);
  const counts = object(data?.counts);
  const ids = object(data?.ids);
  const shown = object(data?.shown);
  const rows = rowMap(data?.rows);
  if (response?.error) noteMissing(response.error);
  if (response?.error || !data || !counts || !ids || !shown || !rows) return null;

  const out: TabHome = { counts: {}, ids: {}, shown: {}, rows };
  for (const tab of COUNT_TABS) {
    const n = counts[tab];
    if (typeof n !== "number" || !Number.isSafeInteger(n) || n < 0) return null;
    out.counts[tab] = n;
    // The database leaves out a tab that has nobody in it (or when no cards were asked for); that means an empty list.
    const all = ids[tab] === undefined ? [] : idList(ids[tab]);
    const first = shown[tab] === undefined ? [] : idList(shown[tab]);
    if (tab !== "custom") {
      if (!all || !first) return null;
      out.ids[tab] = all;
      out.shown[tab] = first;
    }
  }
  return out;
}

/** One tab, page by page. total is exact; only the first TAB_BROWSE_CAP profiles can be paged to. */
export async function loadTabPage(
  rpc: DiscoverRpc,
  mineId: string,
  tab: BrowseView,
  near: string[],
  page: number,
  limit = HOME_PER_TAB,
  idsOnly = false,
): Promise<TabPage | null> {
  if (Date.now() < missingUntil) return null;
  let response: Awaited<ReturnType<DiscoverRpc>>;
  try {
    response = await rpc("discover_tab_page", {
      p_mine: mineId, p_tab: tab, p_near: near, p_page: page, p_limit: limit, p_ids_only: idsOnly,
    });
  } catch {
    return null;
  }
  const data = object(response?.data);
  const rows = rowMap(data?.rows);
  const ids = idList(data?.ids);
  const total = data?.total;
  const shownPage = data?.page;
  if (response?.error) noteMissing(response.error);
  if (response?.error || !data || !rows || !ids || typeof total !== "number" || !Number.isSafeInteger(total) || total < 0
    || typeof shownPage !== "number" || !Number.isSafeInteger(shownPage) || shownPage < 1) return null;
  return { total, page: shownPage, ids, rows };
}

export function tabPageInfo(page: TabPage) {
  const info = discoverPageInfo(page.total, page.page);
  return { ...info, paged: true, exact: true, ...(page.total > TAB_BROWSE_CAP ? { browseCap: TAB_BROWSE_CAP } : {}) };
}

function daysSince(iso: unknown, now: number): number | null {
  const at = typeof iso === "string" ? Date.parse(iso) : NaN;
  return Number.isFinite(at) ? Math.max(0, Math.floor((now - at) / DAY)) : null;
}

function agoLabel(days: number): string {
  if (days < 1) return "today";
  if (days === 1) return "yesterday";
  if (days < 14) return `${days} days ago`;
  return `${Math.floor(days / 7)} weeks ago`;
}

export function isNewRow(row: Record<string, unknown>, now: number): boolean {
  const days = daysSince(row.created_at, now);
  return days != null && days <= NEW_DAYS;
}

export function isActiveRow(row: Record<string, unknown>, now: number): boolean {
  if (row.hide_last_seen === true) return false;
  const days = daysSince(row.last_seen_at, now);
  return days != null && days <= ACTIVE_DAYS;
}

/** Explicitly open to every community ("Any community" / Caste no bar). Not choosing anything does not count. */
export function isOpenToAnyCommunity(row: Record<string, unknown>): boolean {
  return hopeValues(row, "pref_communities").some((value) => {
    const text = value.trim().toLowerCase();
    return text === "any community" || text === "any";
  });
}

/** One short line saying why a profile is in this tab. */
export function tabReason(
  tab: BrowseView,
  row: Record<string, unknown>,
  ctx: { now: number; myCity?: string | null; myState?: string | null; percent?: number | null },
): string | null {
  switch (tab) {
    case "smart":
      return ctx.percent != null ? `${ctx.percent}% match` : "Fits both of you";
    case "new": {
      const days = daysSince(row.created_at, ctx.now);
      return days == null ? "New profile" : `Joined ${agoLabel(days)}`;
    }
    case "nearby": {
      const city = typeof row.current_city === "string" ? row.current_city : null;
      const state = typeof row.current_state === "string" ? row.current_state : typeof row.native_state === "string" ? row.native_state : null;
      const km = kmApart({ city: ctx.myCity ?? null, state: ctx.myState ?? null }, { city, state });
      return km == null ? "Near you" : nearbyLabel(km);
    }
    case "community": {
      const community = object(Array.isArray(row.communities) ? row.communities[0] : row.communities)?.name;
      return typeof community === "string" && community.trim() ? `Same community · ${community.trim()}` : "Same community";
    }
    case "open":
      return "Open to any community";
    case "active": {
      const days = daysSince(row.last_seen_at, ctx.now);
      return days == null ? "Recently active" : `Active ${agoLabel(days)}`;
    }
    default:
      return null;
  }
}

const COUNT_TTL_MS = 60_000;
const COUNT_MAX_ENTRIES = 300;
const countCache = new Map<string, { at: number; counts: Partial<Record<BrowseView, number>> }>();

/** Remember counts the feed already loaded, so the All profiles page can reuse them. */
export function rememberTabCounts(mineId: string, counts: Partial<Record<BrowseView, number>>) {
  countCache.delete(mineId);
  countCache.set(mineId, { at: Date.now(), counts });
  while (countCache.size > COUNT_MAX_ENTRIES) countCache.delete(countCache.keys().next().value as string);
}

/** Exact count for every tab from the database; kept for a minute per member. Null when unavailable. */
export async function exactTabCounts(
  rpc: DiscoverRpc,
  mineId: string,
  mine: Record<string, unknown>,
): Promise<Partial<Record<BrowseView, number>> | null> {
  const hit = countCache.get(mineId);
  if (hit && Date.now() - hit.at < COUNT_TTL_MS) return hit.counts;
  const home = await loadTabHome(rpc, mineId, nearCities(mine), 0, 0);
  if (!home) return null;
  rememberTabCounts(mineId, home.counts);
  return home.counts;
}
