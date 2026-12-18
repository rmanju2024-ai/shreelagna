import { describe, expect, it, vi } from "vitest";
import { discoverTabCounts } from "./discover-tab-counts";

const match = { id: "a", created_at: "2020-01-01", diet: "Vegetarian", mother_tongue: "Kannada", current_city: "Mysuru" };
const mine = { pref_diets: ["Vegetarian"], pref_tongues: ["Kannada"], pref_cities: ["Mysuru"] };

describe("Discover tab counts", () => {
  it("returns one count per tab, with gated tabs at 0 and the All profiles total", async () => {
    const rpc = vi.fn(async (_name: string, args: Record<string, unknown>) => ({
      data: args.p_exact ? { rows: [match], total: 37 } : { rows: [match, { ...match, id: "b" }] },
      error: null,
    }));
    const result = await discoverTabCounts(rpc, "counts-mine", mine);
    expect(result?.counts).toEqual({ smart: 2, kundali: 0, nearby: 0, community: 0, custom: 37 });
    expect(result?.inexact).toEqual([]);
    await discoverTabCounts(rpc, "counts-mine", mine);
    expect(rpc).toHaveBeenCalledTimes(2);
  });
});
