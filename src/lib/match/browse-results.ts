import { kmApart, nearbyLabel, sameCommunity } from "@/lib/geo/city-distance";
import {
  browseRank, compareSmartEvidence, emptyBrowseBuckets, smartPreferenceMatch, type BrowseScoreRow, type BrowseView,
} from "@/lib/match/browse-match";
import { activityTier, compareBrowsePriority, incomeRank, isSubscribedRow, UNKNOWN_NEARBY_KM } from "@/lib/match/browse-priority";
import {
  DISCOVER_BATCH_SIZE, DISCOVER_FEED_LIMIT, discoverPageInfo, loadDiscoverCandidates, loadDiscoverCustom,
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

function samePlace(a: string | null, b: string | null) {
  return a !== null && b !== null && a.toLowerCase() === b.toLowerCase();
}

export async function discoverResults({
  rpc, mine, mineId, filters, full, showCustom, view, page, now = Date.now(),
}: {
  rpc: DiscoverRpc;
  mine: Record<string, unknown>;
  mineId: string;
  filters: BrowseFilters;
  full: boolean;
  showCustom: boolean;
  view: BrowseView;
  page: number;
  now?: number;
}): Promise<DiscoverResults | null> {
  const lists = emptyBrowseBuckets<Ranked>();
  const cards = new Map<string, ResultCard>();
  const viewNotes: DiscoverResults["viewNotes"] = {};
  const myCommunity = browseName(mine.communities);
  const myPlace = { city: browseText(mine.current_city), state: browseText(mine.current_state) };
  const myCountry = browseText(mine.current_country);
  const canCompareKundali = hasKundaliDetails(mine);
  if (!canCompareKundali) viewNotes.kundali = "Kundali not available. Add your birth time, Rashi and Nakshatra to see Kundali matches.";
  if (!myPlace.city && !myPlace.state && !myCountry) viewNotes.nearby = "Add your current city on the profile to see profiles within 100 km.";
  if (!myCommunity) viewNotes.community = "Add your community on the profile to use this list.";

  const self = (row: Record<string, unknown>) => matchSelfFromProfile(row, {
    religion: browseName(row.religions), community: browseName(row.communities),
  });
  const mySelf = self(mine);
  if (full && view === "custom") {
    if (!showCustom) return { cards, lists, info: discoverPageInfo(0, 1), viewNotes };
    const result = await loadDiscoverCustom(rpc, mineId, filters, page);
    if (!result) return null;
    for (const row of result.rows) {
      lists.custom.push({ id: row.id, score: null, order: 0 });
      cards.set(row.id, { row, matchPercent: smartPreferenceMatch(mine, row, mySelf, self(row)).percent });
    }
    return { cards, lists: { ...lists, custom: lists.custom.map(({ id, score }) => ({ id, score })) }, info: result.info, viewNotes };
  }

  const views: readonly RankedView[] = full ? FEED_VIEWS.filter((key) => key === view && !viewNotes[key]) : FEED_VIEWS;
  if (!views.length) return { cards, lists, info: discoverPageInfo(0, 1), viewNotes };
  const priority = new Map<string, Parameters<typeof compareBrowsePriority>[0]>();
  const evidence = new Map<string, { hit: number; total: number }>();
  let sampled = 0;
  const ok = await loadDiscoverCandidates(rpc, mineId, full, (rows) => {
    sampled += rows.length;
    for (const row of rows) {
      const place = { city: browseText(row.current_city), state: browseText(row.current_state) ?? browseText(row.native_state) };
      const km = kmApart(myPlace, place);
      const community = browseName(row.communities);
      const theirSelf = self(row);
      const smart = smartPreferenceMatch(mine, row, mySelf, theirSelf);
      let included = false;
      for (const key of views) {
        let score: string | null = null;
        let order = 0;
        if (key === "smart" && smart.pass) {
          score = smart.label;
          evidence.set(row.id, smart);
        } else if (key === "kundali" && canCompareKundali) {
          const rank = browseRank("kundali", mine, row, mySelf, theirSelf);
          if (rank.pass) {
            score = rank.label;
            order = -(rank.score ?? 0);
          }
        } else if (key === "nearby") {
          if (km != null && km <= 100) {
            score = nearbyLabel(km);
            order = km;
          } else if (!myPlace.city && samePlace(myPlace.state, place.state)) {
            score = "Same state";
            order = UNKNOWN_NEARBY_KM;
          } else if (!myPlace.city && !myPlace.state && samePlace(myCountry, browseText(row.current_country))) {
            score = "Same country";
            order = UNKNOWN_NEARBY_KM;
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
        activity: activityTier(row.last_seen_at, row.hide_last_seen !== false, now),
        income: incomeRank(row.income_band),
        ageGap: theirSelf.ageYears != null && mySelf.ageYears != null ? Math.abs(theirSelf.ageYears - mySelf.ageYears) : 99,
      });
    }
  });
  if (!ok) return null;

  const shown = emptyBrowseBuckets<BrowseScoreRow>();
  let info: DiscoverPageInfo | undefined;
  const counts: DiscoverFeedInfo["counts"] = !full && sampled < DISCOVER_BATCH_SIZE ? {} : undefined;
  for (const key of views) {
    const ranked = lists[key].sort((a, b) => {
      const aEvidence = evidence.get(a.id);
      const bEvidence = evidence.get(b.id);
      const byEvidence = key === "smart" && aEvidence && bEvidence ? compareSmartEvidence(aEvidence, bEvidence) : 0;
      const byCategory = key === "kundali" || key === "nearby" ? a.order - b.order : 0;
      return byEvidence || byCategory || compareBrowsePriority(priority.get(a.id), priority.get(b.id));
      // Stable sort preserves the database's created_at/id order on any remaining tie.
    });
    if (full) {
      info = discoverPageInfo(ranked.length, page);
      const start = (info.page - 1) * info.pageSize;
      shown[key] = ranked.slice(start, start + info.pageSize).map(({ id, score }) => ({ id, score }));
    } else {
      if (counts) counts[key] = ranked.length;
      shown[key] = ranked.slice(0, DISCOVER_FEED_LIMIT).map(({ id, score }) => ({ id, score }));
    }
  }
  const visible = new Set(views.flatMap((key) => shown[key].map((row) => row.id)));
  for (const id of cards.keys()) if (!visible.has(id)) cards.delete(id);
  return { cards, lists: shown, info, feedInfo: full ? undefined : { sampled, counts }, viewNotes };
}
