import type { BrowseView } from "@/lib/match/browse-match";

/** Last known Discover category counts for this browser tab. */
export const DISCOVER_FEED_COUNTS_KEY = "mc-discover-feed-counts-v1";

export type DiscoverFeedCounts = Partial<Record<BrowseView, number>>;

const CATEGORY_VIEWS = ["smart", "kundali", "nearby", "community"] as const satisfies readonly BrowseView[];

export function readDiscoverFeedCounts(raw: string | null | undefined): DiscoverFeedCounts {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: DiscoverFeedCounts = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value === "number" && Number.isFinite(value) && value >= 0) {
        out[key as BrowseView] = Math.floor(value);
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function writeDiscoverFeedCounts(counts: DiscoverFeedCounts): string {
  return JSON.stringify(counts);
}

export function mergeDiscoverFeedCounts(
  current: DiscoverFeedCounts,
  patch: DiscoverFeedCounts,
): DiscoverFeedCounts {
  return { ...current, ...patch };
}

/** Snapshot positive list lengths — never invent zeros from an empty Filter page. */
export function discoverCountsFromLengths(
  lengthOf: (view: BrowseView) => number,
  views: readonly BrowseView[] = CATEGORY_VIEWS,
): DiscoverFeedCounts {
  const out: DiscoverFeedCounts = {};
  for (const view of views) {
    const n = lengthOf(view);
    if (n > 0) out[view] = n;
  }
  return out;
}

/**
 * Resolve a category tab badge.
 *
 * Priority:
 * 1. Active View-all / results total for that tab
 * 2. Live server feed counts (including real zeros for gated tabs)
 * 3. Current in-memory list length when profiles are present
 * 4. Remembered snapshot from an earlier Discover feed / results visit
 * 5. Hide the badge — never paint a fake 0 because Filter cleared the lists
 */
export function discoverCategoryTabCount(opts: {
  itemId: BrowseView;
  activeView: BrowseView;
  fullResults: boolean;
  resultCount: number;
  notesLength: number;
  feedCounts?: DiscoverFeedCounts | null;
  rememberedCounts?: DiscoverFeedCounts | null;
}): number | undefined {
  const { itemId, activeView, fullResults, resultCount, notesLength, feedCounts, rememberedCounts } = opts;

  if (fullResults && itemId === activeView) return resultCount;

  const live = feedCounts?.[itemId];
  if (typeof live === "number") return live;

  if (notesLength > 0) return notesLength;

  const remembered = rememberedCounts?.[itemId];
  if (typeof remembered === "number") return remembered;

  return undefined;
}
