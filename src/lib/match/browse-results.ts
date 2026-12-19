import { citiesWithinKm, kmApart, nearbyLabel, sameCommunity } from "@/lib/geo/city-distance";
import {
  browseRank, compareSmartEvidence, emptyBrowseBuckets, meetsCorePreferences, smartPreferenceMatch, type BrowseScoreRow, type BrowseView,
} from "@/lib/match/browse-match";
import { activityTier, compareBrowsePriority, incomeRank, isSubscribedRow, UNKNOWN_NEARBY_KM } from "@/lib/match/browse-priority";
import {
  DISCOVER_BATCH_SIZE, DISCOVER_FEED_LIMIT, discoverPageInfo, loadDiscoverCandidates, loadDiscoverCustom, scanDiscover,
  type DiscoverFeedInfo, type DiscoverPageInfo, type DiscoverRow, type DiscoverRpc,
} from "@/lib/match/browse-query";
import { hasKundaliDetails } from "@/lib/match/kundali";
import { matchSelfFromProfile } from "@/lib/profile/match-compare";
import { type BrowseFilters } from "@/lib/match/browse-filters";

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

const FEED_VIEWS = ["smart", "kundali", "nearby", "community"] as const;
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

const NEW_PROFILE_MS = 30 * 24 * 60 * 60 * 1000;

function isNewProfile(createdAt: unknown, now: number): boolean {
  const t = typeof createdAt === "string" ? Date.parse(createdAt) : NaN;
  return Number.isFinite(t) && now - t <= NEW_PROFILE_MS;
}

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
  const canCompareKundali = hasKundaliDetails(mine);
  const self = (row: Record<string, unknown>) => matchSelfFromProfile(row, {
    religion: browseName(row.religions), community: browseName(row.communities),
  });
  const mySelf = self(mine);
  const priority = new Map<string, Parameters<typeof compareBrowsePriority>[0]>();
  const evidence = new Map<string, { hit: number; total: number }>();

  for (const row of rows) {
    const place = { city: browseText(row.current_city), state: browseText(row.current_state) ?? browseText(row.native_state) };
    const km = kmApart(myPlace, place);
    const community = browseName(row.communities);
    const theirSelf = self(row);
    const smart = smartPreferenceMatch(mine, row, mySelf, theirSelf);
    const fitsCore = meetsCorePreferences(mine, theirSelf);
    let included = false;
    for (const key of rankedViews) {
      let score: string | null = null;
      let order = 0;
      if (key === "smart" && smart.pass) {
        score = smart.label;
        evidence.set(row.id, smart);
      } else if (!fitsCore) {
        continue;
      } else if (key === "kundali") {
        const rank = canCompareKundali ? browseRank("kundali", mine, row, mySelf, theirSelf) : null;
        const fresh = isNewProfile(row.created_at, now);
        if (fresh || rank?.pass) {
          score = fresh ? (rank?.pass ? `New · ${rank.label}` : "New profile") : rank!.label;
          order = (fresh ? -1000 : 0) - (rank?.pass ? rank.score ?? 0 : 0);
        }
      } else if (key === "nearby") {
        if (km != null && km <= 100) {
          score = nearbyLabel(km);
          order = km;
        }
      } else if (key === "community" && sameCommunity(myCommunity, community)) {
        score = community;
      }
      if (score !== null) {
        included = true;
        lists[key].push({ id: row.id, score, order });
      }
    }
    if (!included) continue;
    cards.set(row.id, { row, matchPercent: smart.percent });
    priority.set(row.id, {
      subscribed: browseSubscribed(row),
      complete: row.is_complete === true,
      nearbyKm: km ?? UNKNOWN_NEARBY_KM,
      activity: activityTier(row.last_seen_at, row.hide_last_seen === true, now),
      income: incomeRank(row.income_band),
      ageGap: theirSelf.ageYears != null && mySelf.ageYears != null ? Math.abs(theirSelf.ageYears - mySelf.ageYears) : 99,
    });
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
      const byEvidence = key === "smart" && aEvidence && bEvidence ? compareSmartEvidence(aEvidence, bEvidence) : 0;
      const byCategory = key === "kundali" || key === "nearby" ? a.order - b.order : 0;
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
    const mySelf = self(resolvedMine);
    for (const row of result.rows) {
      lists.custom.push({ id: row.id, score: null, order: 0 });
      cards.set(row.id, { row, matchPercent: smartPreferenceMatch(resolvedMine, row, mySelf, self(row)).percent });
    }
    return {
      cards,
      lists: { ...lists, custom: lists.custom.map(({ id, score }) => ({ id, score })) },
      info: result.info,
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
      inexact.push("smart", "kundali");
      const narrow: [RankedView, Record<string, unknown> | null][] = [
        ["community", views.includes("community") ? { community: [browseName(resolvedMine.communities)] } : null],
        ["nearby", views.includes("nearby") ? { city: citiesWithinKm(browseText(resolvedMine.current_city)) } : null],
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

  const [resolvedMine, ok] = await Promise.all([
    mineReady,
    loadDiscoverCandidates(rpc, mineId, false, (rows) => {
      sampledRows.push(...rows);
    }),
  ]);
  if (!resolvedMine || !ok) return null;
  return rankDiscoverRows({ mine: resolvedMine, rows: sampledRows, views: FEED_VIEWS, full: false, page, now });
}
