import { parseBrowseFilters } from "@/lib/match/browse-filters";
import type { BrowseView } from "@/lib/match/browse-match";
import { DISCOVER_EXACT_MAX_ROWS, loadDiscoverCustom, type DiscoverRpc } from "@/lib/match/browse-query";
import { discoverResults } from "@/lib/match/browse-results";
import { COUNT_TABS, SQL_TABS, exactTabCounts } from "@/lib/match/discover-tabs";

export type DiscoverTabCounts = {
  counts: Partial<Record<BrowseView, number>>;
  /** Tabs whose number is a lower bound because the scan hit its cap. */
  inexact: BrowseView[];
};

const TABS = SQL_TABS;
const TTL_MS = 5 * 60_000;
const MAX_ENTRIES = 500;
const cache = new Map<string, { at: number; value: DiscoverTabCounts }>();

/** One count per Discover tab, so every tab can show its size without loading its full list. */
export async function discoverTabCounts(
  rpc: DiscoverRpc,
  mineId: string,
  mine: Record<string, unknown>,
): Promise<DiscoverTabCounts | null> {
  const hit = cache.get(mineId);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value;

  // Preferred: the database counts every tab exactly (nothing is a lower bound).
  const exact = await exactTabCounts(rpc, mineId, mine);
  if (exact && COUNT_TABS.every((tab) => typeof exact[tab] === "number")) {
    const value = { counts: { ...exact }, inexact: [] as BrowseView[] };
    cache.delete(mineId);
    cache.set(mineId, { at: Date.now(), value });
    while (cache.size > MAX_ENTRIES) cache.delete(cache.keys().next().value as string);
    return value;
  }

  const filters = parseBrowseFilters({});
  // Each count stands alone: a failed scan must not hide the All profiles total, or the other way round.
  const [ranked, all] = await Promise.all([
    discoverResults({ rpc, mine, mineId, filters, full: true, showCustom: false, view: "smart", page: 1 }).catch(() => null),
    loadDiscoverCustom(rpc, mineId, filters, 1).catch(() => null),
  ]);
  if (!ranked && !all) return null;

  const counts: DiscoverTabCounts["counts"] = {};
  const inexact: BrowseView[] = [];
  if (ranked) {
    for (const tab of TABS) counts[tab] = ranked.lists[tab].length;
    inexact.push(...(ranked.info?.inexact ?? []));
  }
  if (all) {
    counts.custom = all.info.total;
    if (all.info.total >= DISCOVER_EXACT_MAX_ROWS) inexact.push("custom");
  }

  const value = { counts, inexact };
  // A partial answer is shown now but not remembered, so the next visit tries again.
  if (ranked && all) {
    cache.delete(mineId);
    cache.set(mineId, { at: Date.now(), value });
    while (cache.size > MAX_ENTRIES) cache.delete(cache.keys().next().value as string);
  }
  return value;
}
