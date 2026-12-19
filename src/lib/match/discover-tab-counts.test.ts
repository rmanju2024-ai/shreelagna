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
    expect(result?.counts).toEqual({ smart: 2, new: 0, nearby: 0, community: 0, open: 0, active: 0, custom: 37 });
    expect(result?.inexact).toEqual([]);
    const calls = rpc.mock.calls.length;
    await discoverTabCounts(rpc, "counts-mine", mine);
    expect(rpc).toHaveBeenCalledTimes(calls);
  });

  it("still returns the All profiles total when the ranked scan fails, without remembering the partial answer", async () => {
    const rpc = vi.fn(async (_name: string, args: Record<string, unknown>) =>
      args.p_exact ? { data: { rows: [match], total: 9000 }, error: null } : { data: null, error: { message: "timeout" } });
    const result = await discoverTabCounts(rpc, "counts-partial", mine);
    expect(result?.counts).toEqual({ custom: 9000 });
    expect(result?.inexact).toEqual(["custom"]);
    await discoverTabCounts(rpc, "counts-partial", mine);
    expect(rpc.mock.calls.length).toBeGreaterThan(2);
  });

  it("returns the ranked counts when the All profiles total fails", async () => {
    const rpc = vi.fn(async (_name: string, args: Record<string, unknown>) =>
      args.p_exact ? { data: null, error: { message: "timeout" } } : { data: { rows: [match] }, error: null });
    const result = await discoverTabCounts(rpc, "counts-ranked-only", mine);
    expect(result?.counts.smart).toBe(1);
    expect(result?.counts.custom).toBeUndefined();
  });
});
