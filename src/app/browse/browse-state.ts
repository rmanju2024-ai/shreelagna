"use client";

import { useEffect, useMemo, useState } from "react";
import { DISCOVER_FEED_COUNTS_KEY, discoverCountsFromLengths, mergeDiscoverFeedCounts, readDiscoverFeedCounts, writeDiscoverFeedCounts, type DiscoverFeedCounts } from "@/lib/match/discover-feed-counts";
import type { DiscoverTabCounts } from "@/lib/match/discover-tab-counts";
import type { BrowseCardNote } from "@/app/browse/browse-card";
import type { BrowseView } from "@/lib/match/browse-match";

function readStoredFeedCounts(): DiscoverFeedCounts {
  try {
    return readDiscoverFeedCounts(sessionStorage.getItem(DISCOVER_FEED_COUNTS_KEY));
  } catch {
    return {};
  }
}

function storeFeedCounts(counts: DiscoverFeedCounts) {
  try {
    sessionStorage.setItem(DISCOVER_FEED_COUNTS_KEY, writeDiscoverFeedCounts(counts));
  } catch {
    /* private mode */
  }
}

/** Tab sizes from the server, fetched once after the page paints (not part of the first render). */
export function useDiscoverTabCounts(enabled: boolean): DiscoverTabCounts | null {
  const [tabCounts, setTabCounts] = useState<DiscoverTabCounts | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const abort = new AbortController();
    const load = (retries: number): Promise<void> =>
      fetch("/api/discover/counts", { credentials: "same-origin", signal: abort.signal })
        .then((res) => (res.ok && res.status !== 204 ? res.json() : null))
        .then((data: DiscoverTabCounts | null) => {
          if (data && typeof data === "object" && data.counts) {
            setTabCounts({ counts: data.counts, inexact: data.inexact ?? [] });
          } else if (retries > 0) {
            return new Promise<void>((resolve) => setTimeout(resolve, 3000)).then(() => load(retries - 1));
          }
        })
        .catch(() => {});
    void load(2);
    return () => abort.abort();
  }, [enabled]);
  return tabCounts;
}

export function useRememberedFeedCounts(
  knownCounts: DiscoverFeedCounts | undefined,
  softResults: boolean,
  rankedByView: Record<BrowseView, BrowseCardNote[]>,
) {
  const [rememberedCounts, setRememberedCounts] = useState<DiscoverFeedCounts>(readStoredFeedCounts);
  // Persist real totals only — never freeze a feed preview length as the category total.
  const countsPatch = useMemo(() => {
    const fromSoftResults = softResults
      ? discoverCountsFromLengths((view) => rankedByView[view]?.length ?? 0)
      : {};
    return mergeDiscoverFeedCounts(knownCounts ?? {}, fromSoftResults);
  }, [knownCounts, rankedByView, softResults]);
  const [seenPatch, setSeenPatch] = useState<typeof countsPatch | null>(null);
  if (seenPatch !== countsPatch) {
    setSeenPatch(countsPatch);
    if (Object.keys(countsPatch).length) {
      setRememberedCounts((prev) => mergeDiscoverFeedCounts(prev, countsPatch));
    }
  }

  useEffect(() => {
    storeFeedCounts(rememberedCounts);
  }, [rememberedCounts]);
  return rememberedCounts;
}

export function useFilterPanel(wantsFilter: boolean, resultsKey: string) {
  const [filterOpen, setFilterOpen] = useState(wantsFilter);
  const [seenWantsFilter, setSeenWantsFilter] = useState(false);
  if (seenWantsFilter !== wantsFilter) {
    setSeenWantsFilter(wantsFilter);
    if (wantsFilter) setFilterOpen(true);
  }

  // Applying a filter navigates to new results; close the panel so they are shown.
  const [shownResultsKey, setShownResultsKey] = useState(resultsKey);
  if (shownResultsKey !== resultsKey) {
    setShownResultsKey(resultsKey);
    if (resultsKey) setFilterOpen(false);
  }
  return { filterOpen, setFilterOpen };
}
