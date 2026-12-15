import { describe, expect, it } from "vitest";
import {
  DISCOVER_FEED_COUNTS_KEY,
  discoverCategoryTab,
  discoverCategoryTabCount,
  discoverCountsFromLengths,
  mergeDiscoverFeedCounts,
  readDiscoverFeedCounts,
  writeDiscoverFeedCounts,
} from "./discover-feed-counts";

describe("discover feed counts memory", () => {
  it("keeps a stable storage key", () => {
    expect(DISCOVER_FEED_COUNTS_KEY).toBe("mc-discover-feed-counts-v1");
  });

  it("round-trips finite non-negative counts only", () => {
    const raw = writeDiscoverFeedCounts({ smart: 12, nearby: 0, kundali: 4 });
    expect(readDiscoverFeedCounts(raw)).toEqual({ smart: 12, nearby: 0, kundali: 4 });
    expect(readDiscoverFeedCounts(`{"smart":-1,"nearby":"x","community":3.2}`)).toEqual({ community: 3 });
    expect(readDiscoverFeedCounts("nope")).toEqual({});
  });

  it("merges snapshots without dropping earlier categories", () => {
    expect(
      mergeDiscoverFeedCounts({ smart: 11, nearby: 1 }, discoverCountsFromLengths((view) => (
        view === "community" ? 3 : 0
      ))),
    ).toEqual({ smart: 11, nearby: 1, community: 3 });
  });

  it("keeps Smart / Nearby after Advanced Filter clears sibling lists", () => {
    expect(
      discoverCategoryTabCount({
        fullResults: false,
        activeView: "custom",
        itemId: "smart",
        resultCount: 0,
        notesLength: 0,
        rememberedCounts: { smart: 11, nearby: 1, community: 3, kundali: 0 },
      }),
    ).toBe(11);
    expect(
      discoverCategoryTabCount({
        fullResults: false,
        activeView: "custom",
        itemId: "nearby",
        resultCount: 0,
        notesLength: 0,
        rememberedCounts: { smart: 11, nearby: 1, community: 3, kundali: 0 },
      }),
    ).toBe(1);
    expect(
      discoverCategoryTabCount({
        fullResults: false,
        activeView: "custom",
        itemId: "kundali",
        resultCount: 0,
        notesLength: 0,
        rememberedCounts: { smart: 11, nearby: 1, community: 3, kundali: 0 },
      }),
    ).toBe(0);
  });

  it("prefers a remembered full count over a shorter preview so the badge does not flip", () => {
    const base = { fullResults: false, activeView: "smart" as const, itemId: "nearby" as const, resultCount: 0 };
    expect(discoverCategoryTab({ ...base, notesLength: 10, rememberedCounts: { nearby: 37 } }))
      .toEqual({ count: 37, preview: false });
    expect(discoverCategoryTab({ ...base, notesLength: 10 })).toEqual({ count: 10, preview: true });
  });

  it("prefers live feed zeros for gated tabs over remembered guesses", () => {
    expect(
      discoverCategoryTabCount({
        fullResults: false,
        activeView: "smart",
        itemId: "kundali",
        resultCount: 11,
        notesLength: 0,
        feedCounts: { smart: 11, kundali: 0, nearby: 1, community: 3 },
        rememberedCounts: { kundali: 9 },
      }),
    ).toBe(0);
  });

  it("still shows the active View all total on that category tab", () => {
    expect(
      discoverCategoryTabCount({
        fullResults: true,
        activeView: "nearby",
        itemId: "nearby",
        resultCount: 18,
        notesLength: 10,
        rememberedCounts: { nearby: 5, smart: 12 },
      }),
    ).toBe(18);
  });

  it("uses preview list length when the server omitted a counts map", () => {
    expect(
      discoverCategoryTabCount({
        fullResults: false,
        activeView: "smart",
        itemId: "smart",
        resultCount: 10,
        notesLength: 10,
        feedCounts: undefined,
      }),
    ).toBe(10);
  });
});
