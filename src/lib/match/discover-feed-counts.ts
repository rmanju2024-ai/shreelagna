import type { BrowseView } from "@/lib/match/browse-match";

/** Last Discover feed category counts for this browser tab — survives Advanced Filter / View all. */
export const DISCOVER_FEED_COUNTS_KEY = "mc-discover-feed-counts-v1";

export type DiscoverFeedCounts = Partial<Record<BrowseView, number>>;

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

/**
 * Category tab badge on Discover.
 * Full results only load one list — never treat empty sibling lists as a real zero.
 */
export function discoverCategoryTabCount(opts: {
  fullResults: boolean;
  activeView: BrowseView;
  itemId: BrowseView;
  resultCount: number;
  notesLength: number;
  /** True when the feed payload exists (even if counts were omitted for a large sample). */
  hasFeedInfo?: boolean;
  feedCounts?: DiscoverFeedCounts | null;
  rememberedCounts?: DiscoverFeedCounts | null;
}): number | undefined {
  const {
    fullResults, activeView, itemId, resultCount, notesLength, hasFeedInfo, feedCounts, rememberedCounts,
  } = opts;
  if (fullResults && itemId === activeView) return resultCount;
  if (!fullResults) {
    if (hasFeedInfo) return feedCounts?.[itemId];
    return notesLength;
  }
  return feedCounts?.[itemId] ?? rememberedCounts?.[itemId];
}
