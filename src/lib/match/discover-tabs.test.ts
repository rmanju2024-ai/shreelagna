import { beforeEach, describe, expect, it, vi } from "vitest";
import { citiesNearestFirst } from "@/lib/geo/city-distance";
import { allowsCommunity, fitsCommonThree, fitsExtras } from "./browse-match";
import {
  isActiveRow, isNewRow, isOpenToAnyCommunity, loadTabHome, loadTabPage, nearCities, resetTabAvailability, tabPageInfo, tabReason,
} from "./discover-tabs";

const DAY = 24 * 60 * 60 * 1000;
const now = Date.parse("2026-06-30T00:00:00Z");
const ago = (days: number) => new Date(now - days * DAY).toISOString();
const row = (id: string) => ({ id, created_at: "2025-01-01" });
const tabs = ["smart", "new", "nearby", "community", "open", "active"];

function homePayload() {
  const counts = Object.fromEntries([...tabs, "custom"].map((tab, i) => [tab, 1200 + i]));
  const ids = Object.fromEntries(tabs.map((tab) => [tab, ["a", "b"]]));
  const shown = Object.fromEntries(tabs.map((tab) => [tab, ["a"]]));
  return { counts, ids, shown, rows: [row("a"), row("b")] };
}

describe("discover tab data", () => {
  beforeEach(() => resetTabAvailability());

  it("reads exact counts, first pages and swipe trails from one call", async () => {
    const rpc = vi.fn(async () => ({ data: homePayload(), error: null }));
    const home = await loadTabHome(rpc, "me", ["mysuru"]);
    expect(rpc).toHaveBeenCalledWith("discover_tab_home", expect.objectContaining({ p_mine: "me", p_near: ["mysuru"] }));
    expect(home?.counts.custom).toBe(1206);
    expect(home?.counts.smart).toBe(1200);
    expect(home?.shown.smart).toEqual(["a"]);
    expect(home?.ids.nearby).toEqual(["a", "b"]);
    expect(home?.rows.get("b")?.id).toBe("b");
  });

  it("treats a tab the database left out as empty, as it does for an empty tab or a counts-only call", async () => {
    const sparse = { counts: Object.fromEntries([...tabs, "custom"].map((tab) => [tab, 0])), ids: {}, shown: {}, rows: [] };
    const home = await loadTabHome(vi.fn(async () => ({ data: sparse, error: null })), "me", [], 0, 0);
    expect(home?.counts.smart).toBe(0);
    expect(home?.ids.nearby).toEqual([]);
    expect(home?.shown.community).toEqual([]);
  });

  it("returns null for a malformed answer instead of showing wrong numbers", async () => {
    const bad = homePayload();
    bad.counts.smart = -3;
    expect(await loadTabHome(vi.fn(async () => ({ data: bad, error: null })), "me", [])).toBeNull();
    expect(await loadTabHome(vi.fn(async () => ({ data: { counts: {} }, error: null })), "me", [])).toBeNull();
    expect(await loadTabHome(vi.fn(async () => { throw new Error("down"); }), "me", [])).toBeNull();
  });

  it("stops asking the database for a minute once the function is known to be missing", async () => {
    const rpc = vi.fn(async () => ({ data: null, error: { code: "PGRST202", message: "Could not find the function" } }));
    expect(await loadTabHome(rpc, "me", [])).toBeNull();
    expect(await loadTabHome(rpc, "me", [])).toBeNull();
    expect(await loadTabPage(rpc, "me", "smart", [], 1)).toBeNull();
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it("pages one tab with an exact total and flags the browse cap", async () => {
    const rpc = vi.fn(async () => ({ data: { total: 5400, page: 2, ids: ["a"], rows: [row("a")] }, error: null }));
    const page = await loadTabPage(rpc, "me", "new", [], 2, 10);
    expect(rpc).toHaveBeenCalledWith("discover_tab_page", expect.objectContaining({ p_tab: "new", p_page: 2, p_limit: 10 }));
    expect(page?.total).toBe(5400);
    expect(tabPageInfo(page!)).toMatchObject({ total: 5400, page: 2, paged: true, exact: true, browseCap: 1000 });
    expect(tabPageInfo({ ...page!, total: 300 }).browseCap).toBeUndefined();
  });

  it("orders nearby cities by distance, own city first", () => {
    const list = citiesNearestFirst("Mysuru");
    expect(list[0]).toBe("mysuru");
    expect(nearCities({ current_city: "Mysuru" })[0]).toBe("mysuru");
    expect(nearCities({})).toEqual([]);
  });
});

describe("tab membership and reasons", () => {
  it("counts a profile as new for 30 days and active for 7, never when last seen is hidden", () => {
    expect(isNewRow({ created_at: ago(29) }, now)).toBe(true);
    expect(isNewRow({ created_at: ago(31) }, now)).toBe(false);
    expect(isActiveRow({ last_seen_at: ago(6) }, now)).toBe(true);
    expect(isActiveRow({ last_seen_at: ago(9) }, now)).toBe(false);
    expect(isActiveRow({ last_seen_at: ago(1), hide_last_seen: true }, now)).toBe(false);
    expect(isActiveRow({}, now)).toBe(false);
  });

  it("treats only an explicit Any community as Caste no bar", () => {
    expect(isOpenToAnyCommunity({ pref_communities: ["Any community"] })).toBe(true);
    expect(isOpenToAnyCommunity({ pref_community_mode: JSON.stringify({ pref_communities: ["Any community"] }) })).toBe(true);
    expect(isOpenToAnyCommunity({ pref_communities: ["Iyer"] })).toBe(false);
    expect(isOpenToAnyCommunity({})).toBe(false);
    expect(isOpenToAnyCommunity({ prefer_not_community: true })).toBe(false);
  });

  it("writes one short reason per tab", () => {
    const ctx = { now, percent: 92 };
    expect(tabReason("smart", {}, ctx)).toBe("92% match");
    expect(tabReason("new", { created_at: ago(3) }, ctx)).toBe("Joined 3 days ago");
    expect(tabReason("open", {}, ctx)).toBe("Open to any community");
    expect(tabReason("community", { communities: { name: "Iyer" } }, ctx)).toBe("Same community · Iyer");
    expect(tabReason("active", { last_seen_at: ago(0) }, ctx)).toMatch(/^Active /);
    expect(tabReason("custom", {}, ctx)).toBeNull();
  });
});

describe("the common four and each tab's own rules", () => {
  const self = (partial: Record<string, unknown>) => ({
    ageYears: null, heightCm: null, maritalStatus: null, motherTongue: null, religionName: null, ...partial,
  }) as never;

  it("hides someone whose own age or marital choice excludes the viewer, and the other way round", () => {
    const mine = { pref_age_min: 25, pref_age_max: 32 };
    expect(fitsCommonThree(mine, { pref_age_min: 30, pref_age_max: 40 }, self({ ageYears: 28 }), self({ ageYears: 28 }))).toBe(false);
    expect(fitsCommonThree(mine, { pref_age_min: 24, pref_age_max: 40 }, self({ ageYears: 28 }), self({ ageYears: 28 }))).toBe(true);
    expect(fitsCommonThree(mine, {}, self({ ageYears: 28 }), self({ ageYears: 40 }))).toBe(false);
    expect(fitsCommonThree({}, { pref_maritals: ["never_married"] }, self({ maritalStatus: "divorced" }), self({}))).toBe(false);
  });

  it("applies the mother tongue the viewer chose, and nothing when none or Any was chosen", () => {
    expect(fitsCommonThree({ pref_tongues: ["Kannada"] }, {}, self({}), self({ motherTongue: "Tamil" }))).toBe(false);
    expect(fitsCommonThree({ pref_tongues: ["Kannada"] }, {}, self({}), self({ motherTongue: "Kannada" }))).toBe(true);
    expect(fitsCommonThree({ pref_tongues: ["Any language"] }, {}, self({}), self({ motherTongue: "Tamil" }))).toBe(true);
    expect(fitsCommonThree({}, {}, self({}), self({ motherTongue: "Tamil" }))).toBe(true);
  });

  it("lists only the community the viewer chose, or everyone for Any community or nothing chosen", () => {
    expect(allowsCommunity({ pref_communities: ["Kuruba"] }, "Kuruba")).toBe(true);
    expect(allowsCommunity({ pref_communities: ["Kuruba"] }, "Iyer")).toBe(false);
    expect(allowsCommunity({ pref_communities: ["Kuruba"] }, null)).toBe(false);
    expect(allowsCommunity({ pref_communities: ["Any community"] }, "Iyer")).toBe(true);
    expect(allowsCommunity({}, "Iyer")).toBe(true);
    expect(allowsCommunity({ pref_community_mode: JSON.stringify({ pref_communities: ["Kuruba"] }) }, "Iyer")).toBe(false);
  });

  it("adds height and religion for Smart picks, and never hides anyone for an unknown height", () => {
    expect(fitsExtras({}, {}, self({}), self({ heightCm: null }))).toBe(true);
    expect(fitsExtras({ pref_height_min: 170, pref_height_max: 190 }, {}, self({}), self({ heightCm: null }))).toBe(true);
    expect(fitsExtras({ pref_height_min: 170, pref_height_max: 190 }, {}, self({}), self({ heightCm: 150 }))).toBe(false);
    expect(fitsExtras({}, { pref_height_min: 185, pref_height_max: 200 }, self({ heightCm: 170 }), self({}))).toBe(false);
  });
});
