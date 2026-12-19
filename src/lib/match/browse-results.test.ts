import { describe, expect, it, vi } from "vitest";
import { EMPTY_BROWSE_FILTERS } from "./browse-filters";
import { DISCOVER_SCAN_BATCH_SIZE } from "./browse-query";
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
    const recent = Array.from({ length: DISCOVER_SCAN_BATCH_SIZE }, (_, i) => ({
      id: `${i}`, created_at: "2021-01-01", ...(i === 0 ? partial : {}),
    }));
    const rpc = vi.fn().mockResolvedValueOnce({ data: { rows: recent }, error: null })
      .mockResolvedValueOnce({ data: { rows: [match] }, error: null });
    const results = await discoverResults({ ...base, rpc });
    expect(results?.lists.smart.map((row) => row.id)).toEqual(["a", "b"]);
    expect(results?.info).toEqual({ total: 2, page: 1, pageSize: 10 });
    expect(results?.cards.get("a")?.matchPercent).toBe(100);
    // Mother tongue is one of the common four, so it is not part of the percentage: diet and city remain.
    expect(results?.cards.get("b")?.matchPercent).toBe(50);
  });

  it("returns every ranked row so Discover can soft-switch tabs without remounting", async () => {
    const rows = Array.from({ length: 14 }, (_, i) => ({ ...match, id: `${i}` }));
    const rpc = vi.fn(async () => ({ data: { rows }, error: null }));
    const results = await discoverResults({ ...base, rpc, page: 2 });
    expect(results?.info).toEqual({ total: 14, page: 2, pageSize: 10 });
    expect(results?.lists.smart.map((row) => row.id)).toEqual(rows.map((row) => row.id));
    expect(results?.cards.size).toBe(14);
    // A viewer who states no preference is open to everyone who also fits them.
    const open = await discoverResults({ ...base, rpc, mine: {} });
    expect(open?.info?.total).toBe(14);
  });

  it("ranks every open category on View all, not only the active tab", async () => {
    const rows = [
      { ...match, id: "near", current_city: "Mysuru" },
      { ...match, id: "far", current_city: "Delhi" },
    ];
    const rpc = vi.fn(async () => ({ data: { rows }, error: null }));
    const results = await discoverResults({
      ...base,
      rpc,
      view: "smart",
      mine: { ...mine, current_city: "Mysuru", communities: { name: "Iyer" } },
    });
    expect(results?.lists.smart.length).toBeGreaterThan(0);
    expect(results?.lists.nearby.map((row) => row.id)).toContain("near");
    expect(results?.lists.nearby.map((row) => row.id)).not.toContain("far");
  });

  it("lists no Nearby profiles until the viewer has a city, even with a state or country", async () => {
    const rows = [{ ...match, id: "x", current_city: "Mysuru", current_state: "Karnataka", current_country: "India" }];
    const rpc = vi.fn(async () => ({ data: { rows }, error: null }));
    const results = await discoverResults({
      ...base, rpc, mine: { ...mine, current_state: "Karnataka", current_country: "India" },
    });
    expect(results?.lists.nearby).toEqual([]);
    expect(results?.viewNotes.nearby).toMatch(/current city/);
  });

  it("narrows Community and Nearby in SQL once the catalogue outgrows the scan cap", async () => {
    const calls: Record<string, unknown>[] = [];
    const rpc = vi.fn(async (_name: string, args: Record<string, unknown>) => {
      calls.push(args);
      const filters = args.p_filters as { community?: string[]; city?: string[] } | undefined;
      if (filters?.city) return { data: { rows: [{ ...match, id: "old-near", created_at: "2010-01-01" }] }, error: null };
      if (filters?.community) return { data: { rows: [] }, error: null };
      const start = args.p_after_id ? Number(args.p_after_id) + 1 : 0;
      const rows = Array.from({ length: DISCOVER_SCAN_BATCH_SIZE }, (_, i) => ({
        id: String(start + i), created_at: "2021-01-01", current_city: "Delhi",
      }));
      return { data: { rows }, error: null };
    });
    const results = await discoverResults({
      ...base, rpc, view: "nearby", mine: { ...mine, current_city: "Mysuru", communities: { name: "Iyer" } },
    });
    expect(calls.some((args) => (args.p_filters as { community?: string[] } | undefined)?.community?.[0] === "Iyer")).toBe(true);
    expect(calls.some((args) => (args.p_filters as { city?: string[] } | undefined)?.city?.includes("mysuru"))).toBe(true);
    expect(results?.lists.nearby.map((row) => row.id)).toContain("old-near");
    expect(results?.info?.inexact).toEqual(["smart", "new", "active", "open"]);
    expect(results?.info?.more).toBeUndefined();
  });

  it("does not run narrowed scans while the whole catalogue fits in one pass", async () => {
    const rpc = vi.fn(async () => ({ data: { rows: [match] }, error: null }));
    const results = await discoverResults({
      ...base, rpc, mine: { ...mine, current_city: "Mysuru", communities: { name: "Iyer" } },
    });
    expect(rpc).toHaveBeenCalledOnce();
    expect(results?.info?.inexact).toBeUndefined();
  });

  it("lists only new profiles on the New tab, newest first", async () => {
    const rows = Array.from({ length: 20 }, (_, i) => ({
      ...match,
      id: `${i}`,
      created_at: i === 0 ? "2025-12-20" : "2020-01-01",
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
    expect(results?.lists.new).toEqual([{ id: "0", score: "Joined 12 days ago" }]);
    expect(results?.feedInfo?.counts?.new).toBe(1);
    expect(results?.lists.smart.length).toBeGreaterThan(0);
  });

  it("lists New profiles newest first and ignores Kundali scores", async () => {
    const rows = [
      { ...match, id: "old", created_at: "2025-11-01", birth_time: "06:30", rashi: "Mesha", nakshatra: "Ashwini" },
      { ...match, id: "newer", created_at: "2025-12-25" },
      { ...match, id: "newest", created_at: "2025-12-28" },
    ];
    const rpc = vi.fn(async () => ({ data: { rows }, error: null }));
    const results = await discoverResults({
      ...base, full: false, rpc, now: Date.parse("2025-12-30"),
      mine: { ...mine, current_city: "Mysuru", communities: { name: "Iyer" } },
    });
    expect(results?.lists.new.map((row) => row.id)).toEqual(["newest", "newer"]);
  });

  it("always reports a count for every feed tab, marking it a lower bound on a large catalogue", async () => {
    const rows = Array.from({ length: 48 }, (_, i) => ({ id: `${i}`, created_at: "2021-01-01" }));
    const rpc = vi.fn(async () => ({ data: { rows }, error: null }));
    const results = await discoverResults({ ...base, rpc, full: false, showCustom: false });
    expect(results?.feedInfo?.counts).toEqual({ smart: 0, new: 0, nearby: 0, community: 0, open: 0, active: 0 });
    expect(results?.feedInfo?.inexact).toEqual(["smart", "new", "active", "open"]);
  });
});

describe("All profiles loading", () => {
  it("asks for the exact total while the page is still loading, not after it", async () => {
    const order: string[] = [];
    let finishPage: (value: unknown) => void = () => undefined;
    const rpc = vi.fn((name: string) => {
      order.push(`start ${name}`);
      if (name === "discover_page") {
        return new Promise((resolve) => {
          finishPage = (value) => {
            order.push("finish discover_page");
            resolve(value);
          };
        });
      }
      return Promise.resolve({
        data: {
          counts: Object.fromEntries(["smart", "new", "nearby", "community", "open", "active"].map((tab) => [tab, 1]).concat([["custom", 1234]])),
          ids: {},
          shown: {},
          rows: [],
        },
        error: null,
      });
    });
    const pending = discoverResults({ ...base, rpc: rpc as never, mineId: "parallel-total", view: "custom" });
    // Let the profile resolve and the count call go out; the page is still outstanding.
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(order).toContain("start discover_tab_home");
    expect(order).not.toContain("finish discover_page");
    finishPage({ data: { rows: [match], total: 1 }, error: null });
    const results = await pending;
    expect(results?.info?.total).toBe(1234);
    expect(results?.info?.exact).toBe(true);
  });
});
