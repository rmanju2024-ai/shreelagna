import { describe, expect, it } from "vitest";
import {
  DISCOVER_FEED_COUNTS_KEY,
  discoverCategoryTabCount,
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

  it("does not treat empty Advanced Filter sibling lists as zero", () => {
    expect(
      discoverCategoryTabCount({
        fullResults: true,
        activeView: "custom",
        itemId: "smart",
        resultCount: 7,
        notesLength: 0,
        rememberedCounts: { smart: 12, nearby: 5 },
      }),
    ).toBe(12);
    expect(
      discoverCategoryTabCount({
        fullResults: true,
        activeView: "custom",
        itemId: "nearby",
        resultCount: 7,
        notesLength: 0,
        rememberedCounts: { smart: 12, nearby: 5 },
      }),
    ).toBe(5);
    expect(
      discoverCategoryTabCount({
        fullResults: true,
        activeView: "custom",
        itemId: "kundali",
        resultCount: 7,
        notesLength: 0,
        rememberedCounts: { smart: 12, nearby: 5 },
      }),
    ).toBeUndefined();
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

  it("on the feed, omits badges when counts were skipped for a large sample", () => {
    expect(
      discoverCategoryTabCount({
        fullResults: false,
        activeView: "smart",
        itemId: "smart",
        resultCount: 10,
        notesLength: 10,
        hasFeedInfo: true,
        feedCounts: undefined,
      }),
    ).toBeUndefined();
  });
});
