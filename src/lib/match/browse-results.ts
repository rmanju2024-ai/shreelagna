import { citiesWithinKm, kmApart, sameCommunity } from "@/lib/geo/city-distance";
import {
  COMMON_FOUR, allowsCommunity, compareSmartEvidence, emptyBrowseBuckets, fitsCommonThree, fitsExtras, preferenceEvidence, type BrowseScoreRow, type BrowseView,
} from "@/lib/match/browse-match";
import {
  TAB_BROWSE_CAP, exactTabCounts, isActiveRow, isNewRow, isOpenToAnyCommunity, loadTabHome, loadTabPage,
  nearCities, rememberTabCounts, tabPageInfo, tabReason, type TabHome, type TabPage,
} from "@/lib/match/discover-tabs";
import { activityTier, compareBrowsePriority, incomeRank, isSubscribedRow, UNKNOWN_NEARBY_KM } from "@/lib/match/browse-priority";
import {
  DISCOVER_BATCH_SIZE, DISCOVER_FEED_LIMIT, discoverPageInfo, loadDiscoverCandidates, loadDiscoverCustom, scanDiscover,
  type DiscoverFeedInfo, type DiscoverPageInfo, type DiscoverRow, type DiscoverRpc,
} from "@/lib/match/browse-query";
import { matchSelfFromProfile } from "@/lib/profile/match-compare";
import { browseFiltersActive, type BrowseFilters } from "@/lib/match/browse-filters";

export function browseText(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

export function browseName(value: unknown): string | null {
  const row: unknown = Array.isArray(value) ? value[0] : value;
  return row && typeof row === "object" && "name" in row ? browseText(row.name) : null;
}

export function browseSubscribed(row: Record<string, unknown>): boolean {
  return row.paid === true || isSubscribedRow(row);
}

const FEED_VIEWS = ["smart", "new", "nearby", "community", "active", "open"] as const;
type RankedView = (typeof FEED_VIEWS)[number];
type Ranked = BrowseScoreRow & { order: number };
type ResultCard = { row: DiscoverRow; matchPercent: number | null };
export type DiscoverResults = {
  cards: Map<string, ResultCard>;
  lists: Record<BrowseView, BrowseScoreRow[]>;
  info?: DiscoverPageInfo;
  feedInfo?: DiscoverFeedInfo;
  viewNotes: Partial<Record<BrowseView, string>>;
};

function emptyNotes(mine: Record<string, unknown>): DiscoverResults["viewNotes"] {
  const viewNotes: DiscoverResults["viewNotes"] = {};
  const myCommunity = browseName(mine.communities);
  const myPlace = { city: browseText(mine.current_city), state: browseText(mine.current_state) };
  if (!myPlace.city) {
    viewNotes.nearby = "Add your current city to see profiles within 100 km.";
  }
  if (!myCommunity) viewNotes.community = "Add your community on the profile to use this list.";
  return viewNotes;
}

function matchPercentOf(row: DiscoverRow): number | null {
  return typeof row.match_pct === "number" && Number.isFinite(row.match_pct) ? row.match_pct : null;
}

/** The database's first page of every tab, with exact counts, shaped like the in-app ranking's result. */
function resultsFromTabHome(home: TabHome, mine: Record<string, unknown>, notes: DiscoverResults["viewNotes"], now: number): DiscoverResults {
  const myCity = browseText(mine.current_city);
  const myState = browseText(mine.current_state);
  const lists = emptyBrowseBuckets<BrowseScoreRow>();
  const cards = new Map<string, ResultCard>();
  const counts: NonNullable<DiscoverFeedInfo["counts"]> = {};
  const trails: NonNullable<DiscoverFeedInfo["trails"]> = {};
  for (const tab of FEED_VIEWS) {
    if (notes[tab]) {
      counts[tab] = 0;
      continue;
    }
    counts[tab] = home.counts[tab] ?? 0;
    const shownIds = home.shown[tab] ?? [];
    lists[tab] = shownIds.flatMap((id) => {
      const row = home.rows.get(id);
      if (!row) return [];
      const percent = matchPercentOf(row);
      cards.set(id, { row, matchPercent: percent });
      return [{ id, score: tabReason(tab, row, { now, myCity, myState, percent }) }];
    });
    const all = home.ids[tab] ?? [];
    if (all.length > shownIds.length) trails[tab] = all;
  }
  counts.custom = home.counts.custom ?? 0;
  return { cards, lists, viewNotes: notes, feedInfo: { sampled: counts.custom, counts, trails } };
}

/** One page of one tab from the database, with an exact total. */
function resultsFromTabPage(
  tab: RankedView, page: TabPage, mine: Record<string, unknown>, notes: DiscoverResults["viewNotes"], now: number,
): DiscoverResults {
  const myCity = browseText(mine.current_city);
  const myState = browseText(mine.current_state);
  const lists = emptyBrowseBuckets<BrowseScoreRow>();
  const cards = new Map<string, ResultCard>();
  lists[tab] = page.ids.flatMap((id) => {
    const row = page.rows.get(id);
    if (!row) return [];
    const percent = matchPercentOf(row);
    cards.set(id, { row, matchPercent: percent });
    return [{ id, score: tabReason(tab, row, { now, myCity, myState, percent }) }];
  });
  return { cards, lists, info: tabPageInfo(page), viewNotes: notes };
}

function rankDiscoverRows({
  mine, rows, views, full, page, now, activeView, inexact = [],
}: {
  mine: Record<string, unknown>;
  rows: DiscoverRow[];
  views: readonly RankedView[];
  full: boolean;
  page: number;
  now: number;
  /** When full, info/total follow this tab; every ranked tab still returns its full list for soft switching. */
  activeView?: RankedView;
  /** Views whose scan stopped at the cap, so their counts are lower bounds. */
  inexact?: readonly RankedView[];
}): DiscoverResults {
  const lists = emptyBrowseBuckets<Ranked>();
  const cards = new Map<string, ResultCard>();
  const viewNotes = emptyNotes(mine);
  // Skip gated tabs on feed and View all — no Node ranking when Kundali/city/community is missing.
  const rankedViews = views.filter((key) => !viewNotes[key]);
  if (!rankedViews.length) {
    const emptyInfo = full ? discoverPageInfo(0, 1) : undefined;
    const feedInfo = full
      ? undefined
      : { sampled: 0, counts: Object.fromEntries(views.map((key) => [key, 0])) as DiscoverFeedInfo["counts"] };
    return { cards, lists, info: emptyInfo, feedInfo, viewNotes };
  }

  const myCommunity = browseName(mine.communities);
  const myPlace = { city: browseText(mine.current_city), state: browseText(mine.current_state) };
  const self = (row: Record<string, unknown>) => matchSelfFromProfile(row, {
    religion: browseName(row.religions), community: browseName(row.communities),
  });
  const mySelf = self(mine);
  const priority = new Map<string, Parameters<typeof compareBrowsePriority>[0]>();
  const evidence = new Map<string, { hit: number; total: number }>();

  // Smart picks takes everyone at 60%+ of your other stated choices; under 10 people relaxes it to 40%, then to everyone.
  const smartPool: { id: string; pct: number | null }[] = [];
  for (const row of rows) {
    const place = { city: browseText(row.current_city), state: browseText(row.current_state) ?? browseText(row.native_state) };
    const km = kmApart(myPlace, place);
    const community = browseName(row.communities);
    const theirSelf = self(row);
    // The common four, on every tab except All profiles: age, marital status and mother tongue allowed by both
    // profiles, the mother tongue and the community you chose (nothing chosen, or "Any", allows everyone).
    if (!fitsCommonThree(mine, row, mySelf, theirSelf)) continue;
    const sameCaste = allowsCommunity(mine, community);
    // Caste no bar skips only the community rule: those profiles chose to consider every community.
    const open = isOpenToAnyCommunity(row);
    if (!sameCaste && !open) continue;
    // Each tab then adds only its own rule, never one of the four. Smart picks and Same community rank on the
    // viewer's other stated choices (height, religion, diet, education, work, income, place).
    const other = preferenceEvidence(mine, theirSelf, undefined, COMMON_FOUR);
    const percent = other.total ? Math.round((other.hit / other.total) * 100) : null;
    const extras = fitsExtras(mine, row, mySelf, theirSelf);
    const reason = (key: RankedView) => tabReason(key, row, { now, myCity: myPlace.city, myState: myPlace.state, percent });
    let included = false;
    for (const key of rankedViews) {
      let score: string | null = null;
      let order = 0;
      if (key === "open") {
        if (open) score = reason(key);
      } else if (!sameCaste) {
        continue;
      } else if (key === "smart") {
        if (extras) smartPool.push({ id: row.id, pct: percent });
      } else if (key === "new") {
        if (isNewRow(row, now)) {
          score = reason(key);
          order = -Date.parse(row.created_at);
        }
      } else if (key === "nearby") {
        if (km != null && km <= 100) {
          score = reason(key);
          order = km;
        }
      } else if (key === "community") {
        if (myCommunity && sameCommunity(myCommunity, community)) score = reason(key);
      } else if (key === "active") {
        if (isActiveRow(row, now)) {
          score = reason(key);
          order = -Date.parse(String(row.last_seen_at));
        }
      }
      if (score !== null) {
        included = true;
        lists[key].push({ id: row.id, score, order });
      }
    }
    if (extras && sameCaste && rankedViews.includes("smart")) included = true;
    if (!included) continue;
    evidence.set(row.id, other);
    cards.set(row.id, { row, matchPercent: percent });
    priority.set(row.id, {
      subscribed: browseSubscribed(row),
      complete: row.is_complete === true,
      nearbyKm: km ?? UNKNOWN_NEARBY_KM,
      activity: activityTier(row.last_seen_at, row.hide_last_seen === true, now),
      income: incomeRank(row.income_band),
      ageGap: theirSelf.ageYears != null && mySelf.ageYears != null ? Math.abs(theirSelf.ageYears - mySelf.ageYears) : 99,
    });
  }
  if (rankedViews.includes("smart")) {
    const at = (min: number) => smartPool.filter((item) => item.pct != null && item.pct >= min).length;
    const bar = at(60) >= 10 ? 60 : at(40) >= 10 ? 40 : 0;
    const byId = new Map(rows.map((row) => [row.id, row]));
    for (const item of smartPool) {
      if (item.pct != null && item.pct < bar) continue;
      const row = byId.get(item.id);
      if (!row) continue;
      lists.smart.push({
        id: item.id,
        order: 0,
        score: tabReason("smart", row, { now, myCity: myPlace.city, myState: myPlace.state, percent: item.pct }),
      });
    }
  }

  const shown = emptyBrowseBuckets<BrowseScoreRow>();
  let info: DiscoverPageInfo | undefined;
  const sampled = rows.length;
  const wholeCatalogue = sampled < DISCOVER_BATCH_SIZE;
  const counts: DiscoverFeedInfo["counts"] = full ? undefined : {};
  const trails: DiscoverFeedInfo["trails"] = counts && wholeCatalogue ? {} : undefined;
  for (const key of rankedViews) {
    const ranked = lists[key].sort((a, b) => {
      const aEvidence = evidence.get(a.id);
      const bEvidence = evidence.get(b.id);
      const byEvidence = (key === "smart" || key === "community") && aEvidence && bEvidence ? compareSmartEvidence(aEvidence, bEvidence) : 0;
      const byCategory = key === "new" || key === "nearby" || key === "active" ? a.order - b.order : 0;
      return byEvidence || byCategory || compareBrowsePriority(priority.get(a.id), priority.get(b.id));
      // Stable sort preserves the database's created_at/id order on any remaining tie.
    });
    if (full) {
      // Keep every ranked row so Discover can soft-switch tabs without a remount / "Finding matches" wait.
      shown[key] = ranked.map(({ id, score }) => ({ id, score }));
    } else {
      if (counts) counts[key] = ranked.length;
      if (trails) trails[key] = ranked.map(({ id }) => id);
      shown[key] = ranked.slice(0, DISCOVER_FEED_LIMIT).map(({ id, score }) => ({ id, score }));
    }
  }
  if (full) {
    const focus = activeView && rankedViews.includes(activeView) ? activeView : rankedViews[0];
    info = discoverPageInfo(focus ? shown[focus].length : 0, page);
    if (focus && inexact.includes(focus)) info.more = true;
    if (inexact.length) info.inexact = [...inexact];
  }
  if (counts) {
    for (const key of views) {
      if (viewNotes[key]) {
        counts[key] = 0;
        if (trails) delete trails[key];
      }
    }
  }
  const visible = new Set(rankedViews.flatMap((key) => shown[key].map((row) => row.id)));
  for (const id of cards.keys()) if (!visible.has(id)) cards.delete(id);
  return { cards, lists: shown, info, feedInfo: full ? undefined : { sampled, counts, trails, inexact: wholeCatalogue ? undefined : [...rankedViews] }, viewNotes };
}

/** Warm-instance cache of the View all scan so tab and page changes skip the 10 sequential RPC batches. */
const SCAN_TTL_MS = 90_000;
const SCAN_MAX_ENTRIES = 12;
const scanCache = new Map<string, { at: number; rows: DiscoverRow[]; capped: boolean }>();

export async function discoverResults({
  rpc, mine, mineId, filters, full, showCustom, view, page, now: fixedNow, resolveMine,
}: {
  rpc: DiscoverRpc;
  mine?: Record<string, unknown> | null;
  /** When set, loads the working profile in parallel with Discover candidates. */
  resolveMine?: () => Promise<Record<string, unknown> | null>;
  mineId: string;
  filters: BrowseFilters;
  full: boolean;
  showCustom: boolean;
  view: BrowseView;
  page: number;
  now?: number;
}): Promise<DiscoverResults | null> {
  const now = fixedNow ?? Date.now();
  const mineReady = resolveMine ? resolveMine() : Promise.resolve(mine ?? null);

  if (full && view === "custom") {
    // The page query stops counting at 1000; the database knows the real total of everyone eligible. That
    // count starts as soon as the profile is known, alongside the page, instead of after it (a second wait).
    const exactReady = showCustom && !browseFiltersActive(filters)
      ? mineReady.then((found) => (found ? exactTabCounts(rpc, mineId, found) : null)).catch(() => null)
      : null;
    const [resolvedMine, result] = await Promise.all([
      mineReady,
      showCustom ? loadDiscoverCustom(rpc, mineId, filters, page) : Promise.resolve({ rows: [] as DiscoverRow[], info: discoverPageInfo(0, 1) }),
    ]);
    if (!resolvedMine) return null;
    const lists = emptyBrowseBuckets<Ranked>();
    const cards = new Map<string, ResultCard>();
    const viewNotes = emptyNotes(resolvedMine);
    if (!showCustom) return { cards, lists, info: discoverPageInfo(0, 1), viewNotes };
    if (!result) return null;
    const self = (row: Record<string, unknown>) => matchSelfFromProfile(row, {
      religion: browseName(row.religions), community: browseName(row.communities),
    });
    for (const row of result.rows) {
      lists.custom.push({ id: row.id, score: null, order: 0 });
      const other = preferenceEvidence(resolvedMine, self(row), undefined, COMMON_FOUR);
      cards.set(row.id, { row, matchPercent: other.total ? Math.round((other.hit / other.total) * 100) : null });
    }
    let info = result.info;
    if (exactReady) {
      const exact = (await exactReady)?.custom;
      if (typeof exact === "number" && exact >= info.total) {
        info = { ...discoverPageInfo(exact, info.page), exact: true, ...(exact > TAB_BROWSE_CAP ? { browseCap: TAB_BROWSE_CAP } : {}) };
      }
    }
    return {
      cards,
      lists: { ...lists, custom: lists.custom.map(({ id, score }) => ({ id, score })) },
      info,
      viewNotes,
    };
  }

  const sampledRows: DiscoverRow[] = [];

  // View all needs the profile first so gated categories skip the candidate RPC.
  // The default feed loads the profile in parallel with the first Discover batch.
  if (full) {
    const resolvedMine = await mineReady;
    if (!resolvedMine) return null;
    const notes = emptyNotes(resolvedMine);
    // Rank every open category once so tab changes stay on-page (no Discover loading remount).
    const views = FEED_VIEWS.filter((key) => !notes[key]);
    const activeView = FEED_VIEWS.includes(view as RankedView) ? (view as RankedView) : undefined;
    if (!views.length || (activeView && notes[activeView])) {
      return { cards: new Map(), lists: emptyBrowseBuckets(), info: discoverPageInfo(0, 1), viewNotes: notes };
    }
    if (activeView && fixedNow === undefined) {
      const tabPage = await loadTabPage(rpc, mineId, activeView, nearCities(resolvedMine), page);
      if (tabPage) return resultsFromTabPage(activeView, tabPage, resolvedMine, notes, now);
    }
    const hit = fixedNow === undefined ? scanCache.get(mineId) : undefined;
    let general: { ok: boolean; capped: boolean };
    if (hit && Date.now() - hit.at < SCAN_TTL_MS) {
      sampledRows.push(...hit.rows);
      general = { ok: true, capped: hit.capped };
    } else {
      general = await scanDiscover(rpc, mineId, true, (rows) => {
        sampledRows.push(...rows);
      });
      if (general.ok && fixedNow === undefined) {
        scanCache.delete(mineId);
        scanCache.set(mineId, { at: Date.now(), rows: [...sampledRows], capped: general.capped });
        while (scanCache.size > SCAN_MAX_ENTRIES) scanCache.delete(scanCache.keys().next().value as string);
      }
    }
    if (!general.ok) return null;
    const inexact: RankedView[] = [];
    let candidates = sampledRows;
    if (general.capped) {
      // Large catalogue: the newest-rows scan can miss relevant people, so Community and Nearby
      // are narrowed in SQL (exact name / city list) and scanned on their own.
      inexact.push("smart", "new", "active", "open");
      const narrow: [RankedView, Record<string, unknown> | null][] = [
        ["community", views.includes("community") ? { community: [browseName(resolvedMine.communities)] } : null],
        ["nearby", views.includes("nearby") ? { city: citiesWithinKm(browseText(resolvedMine.current_city), undefined, browseText(resolvedMine.current_state)) } : null],
      ];
      const extra = await Promise.all(narrow.map(async ([key, filters]) => {
        if (!filters) return null;
        const rows: DiscoverRow[] = [];
        const scan = await scanDiscover(rpc, mineId, true, (batch) => { rows.push(...batch); }, filters);
        return { key, rows, ...scan };
      }));
      const seen = new Map(sampledRows.map((row) => [row.id, row]));
      for (const item of extra) {
        if (!item) continue;
        if (!item.ok) { inexact.push(item.key); continue; }
        if (item.capped) inexact.push(item.key);
        for (const row of item.rows) seen.set(row.id, row);
      }
      candidates = [...seen.values()].sort((a, b) =>
        a.created_at === b.created_at ? (a.id < b.id ? 1 : -1) : a.created_at < b.created_at ? 1 : -1);
    }
    return rankDiscoverRows({
      mine: resolvedMine,
      rows: candidates,
      inexact,
      views,
      full: true,
      page,
      now,
      activeView: activeView && !notes[activeView] ? activeView : views[0],
    });
  }

  if (fixedNow === undefined) {
    const resolved = await mineReady;
    if (!resolved) return null;
    const home = await loadTabHome(rpc, mineId, nearCities(resolved));
    if (home) {
      rememberTabCounts(mineId, home.counts);
      return resultsFromTabHome(home, resolved, emptyNotes(resolved), now);
    }
  }

  const [resolvedMine, ok] = await Promise.all([
    mineReady,
    loadDiscoverCandidates(rpc, mineId, false, (rows) => {
      sampledRows.push(...rows);
    }),
  ]);
  if (!resolvedMine || !ok) return null;
  return rankDiscoverRows({ mine: resolvedMine, rows: sampledRows, views: FEED_VIEWS, full: false, page, now });
}
