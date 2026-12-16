import { describe, expect, it } from "vitest";
import { browseCardAlbum, browseCardTag, isFeaturedBrowseCard, type BrowseCardNote } from "./browse-card";

function note(partial: Partial<BrowseCardNote> = {}): BrowseCardNote {
  return { id: "p1", href: "/browse/p1", name: "Jayesh", ...partial };
}

describe("browseCardAlbum", () => {
  it("uses up to two unique photos and falls back to the cover", () => {
    expect(browseCardAlbum(note({ photoUrl: "a.jpg" }))).toEqual(["a.jpg"]);
    expect(browseCardAlbum(note({ photoUrl: "a.jpg", photoUrls: ["a.jpg", "b.jpg", "c.jpg", "d.jpg"] }))).toEqual([
      "a.jpg",
      "b.jpg",
    ]);
  });
});

describe("isFeaturedBrowseCard", () => {
  it("is a visual boost only for paid profiles", () => {
    expect(isFeaturedBrowseCard(note())).toBe(false);
    expect(isFeaturedBrowseCard(note({ subscribed: true }))).toBe(true);
    expect(isFeaturedBrowseCard(note({ complete: true, matchPercent: 95 }))).toBe(false);
    expect(isFeaturedBrowseCard(note({ subscribed: true, reviewing: true }))).toBe(false);
    expect(
      isFeaturedBrowseCard(
        note({
          subscribed: true,
          staff: {
            memberCode: "SL-1",
            completePct: 90,
            filled: 16,
            total: 18,
            ready: true,
            nextGap: null,
            cover: "Gold",
            income: null,
          },
        }),
      ),
    ).toBe(false);
  });
});

describe("browseCardTag", () => {
  const now = Date.parse("2026-12-16T00:00:00Z");
  it("shows the first that applies: Featured, New, then Kundali", () => {
    const fresh = "2026-12-01T00:00:00Z";
    expect(browseCardTag(note({ subscribed: true, created_at: fresh, kundali: "Kundali 24/36" }), now)?.text).toBe("Featured");
    expect(browseCardTag(note({ created_at: fresh, kundali: "Kundali 24/36" }), now)?.text).toBe("New");
    expect(browseCardTag(note({ created_at: "2026-01-01T00:00:00Z", kundali: "Kundali 24/36" }), now)?.text).toBe("Kundali 24/36");
    expect(browseCardTag(note({ created_at: "2026-01-01T00:00:00Z" }), now)).toBeNull();
    expect(browseCardTag(note({ reviewing: true, created_at: fresh }), now)).toBeNull();
  });
});