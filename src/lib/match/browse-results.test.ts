import { describe, expect, it, vi } from "vitest";
import { EMPTY_BROWSE_FILTERS } from "./browse-filters";
import { DISCOVER_BATCH_SIZE } from "./browse-query";
import { discoverResults } from "./browse-results";

const now = Date.parse("2026-01-01");
const mine = { pref_diets: ["Vegetarian"], pref_tongues: ["Kannada"], pref_cities: ["Mysuru"] };
const base = {
  mine, mineId: "mine", filters: EMPTY_BROWSE_FILTERS, full: true, showCustom: true,
  view: "smart" as const, page: 1, now,
};
const match = { id: "a", created_at: "2020-01-01", diet: "Vegetarian", mother_tongue: "Kannada", current_city: "Mysuru" };
const partial = { ...match, id: "b", current_city: "Bengaluru", paid: true, is_complete: true };

describe("Discover server results", () => {
  it("ranks preference fit before paid promotion, even for matches outside the newest batch", async () => {
    const recent = Array.from({ length: DISCOVER_BATCH_SIZE }, (_, i) => ({
      id: `${i}`, created_at: "2021-01-01", ...(i === 0 ? partial : {}),
    }));
    const rpc = vi.fn().mockResolvedValueOnce({ data: { rows: recent }, error: null })
      .mockResolvedValueOnce({ data: { rows: [match] }, error: null });
    const results = await discoverResults({ ...base, rpc });
    expect(results?.lists.smart.map((row) => row.id)).toEqual(["a", "b"]);
    expect(results?.info).toEqual({ total: 2, page: 1, pageSize: 10 });
    expect(results?.cards.get("a")?.matchPercent).toBe(100);
    expect(results?.cards.get("b")?.matchPercent).toBe(67);
  });

  it("only keeps cards on the requested ranked page and does not inflate blank scores", async () => {
    const rows = Array.from({ length: 14 }, (_, i) => ({ ...match, id: `${i}` }));
    const rpc = vi.fn(async () => ({ data: { rows }, error: null }));
    const results = await discoverResults({ ...base, rpc, page: 2 });
    expect(results?.info).toEqual({ total: 14, page: 2, pageSize: 10 });
    expect([...results?.cards.keys() ?? []]).toEqual(["10", "11", "12", "13"]);
    const empty = await discoverResults({ ...base, rpc, mine: {} });
    expect(empty?.info?.total).toBe(0);
  });

  it("skips kundali ranking on the feed when the viewer has no chart details", async () => {
    const rows = Array.from({ length: 20 }, (_, i) => ({
      ...match,
      id: `${i}`,
      birth_time: "06:30",
      rashi: "Mesha",
      nakshatra: "Ashwini",
    }));
    const rpc = vi.fn(async () => ({ data: { rows }, error: null }));
    const results = await discoverResults({
      ...base,
      full: false,
      rpc,
      mine: { ...mine, current_city: "Mysuru", communities: { name: "Iyer" } },
    });
    expect(results?.viewNotes.kundali).toMatch(/Kundali needs birth time, Rashi and Nakshatra/);
    expect(results?.lists.kundali).toEqual([]);
    expect(results?.feedInfo?.counts?.kundali).toBe(0);
    expect(results?.lists.smart.length).toBeGreaterThan(0);
  });
});
