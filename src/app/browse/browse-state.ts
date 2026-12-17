"use client";

import { useEffect, useMemo, useState } from "react";
import { DISCOVER_FEED_COUNTS_KEY, discoverCountsFromLengths, mergeDiscoverFeedCounts, readDiscoverFeedCounts, writeDiscoverFeedCounts, type DiscoverFeedCounts } from "@/lib/match/discover-feed-counts";
import type { DiscoverFeedInfo } from "@/lib/match/browse-query";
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

export function useRememberedFeedCounts(
  feedInfo: DiscoverFeedInfo | undefined,
  softResults: boolean,
  rankedByView: Record<BrowseView, BrowseCardNote[]>,
) {
  const [rememberedCounts, setRememberedCounts] = useState<DiscoverFeedCounts>(readStoredFeedCounts);
  // Persist real totals only — never freeze a feed preview length as the category total.
  const countsPatch = useMemo(() => {
    const fromSoftResults = softResults
      ? discoverCountsFromLengths((view) => rankedByView[view]?.length ?? 0)
      : {};
    return mergeDiscoverFeedCounts(feedInfo?.counts ?? {}, fromSoftResults);
  }, [feedInfo, rankedByView, softResults]);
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
