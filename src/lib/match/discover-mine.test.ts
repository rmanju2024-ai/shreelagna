import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/server", () => ({ createServiceClient: () => null }));

import { loadDiscoverMine } from "./discover-mine";

function client(respond: (columns: string) => { data: unknown; error: unknown }) {
  const select = vi.fn((columns: string) => ({
    eq: () => ({ maybeSingle: async () => respond(columns) }),
  }));
  return { db: { from: () => ({ select }) }, select };
}

describe("Discover working profile", () => {
  it("uses the slim select when every column exists", async () => {
    const { db, select } = client(() => ({ data: { id: "m" }, error: null }));
    expect(await loadDiscoverMine(db, "m")).toEqual({ id: "m" });
    expect(select).toHaveBeenCalledTimes(1);
  });

  it("reads the whole row when a column has drifted in production, so counts still load", async () => {
    const { db, select } = client((columns) =>
      columns.includes("pref_religions")
        ? { data: null, error: { message: "column profiles.pref_religions does not exist" } }
        : { data: { id: "m", pref_age_min: 24 }, error: null });
    expect(await loadDiscoverMine(db, "m")).toEqual({ id: "m", pref_age_min: 24 });
    expect(select).toHaveBeenCalledTimes(2);
  });

  it("gives up with null when both reads fail", async () => {
    const { db } = client(() => ({ data: null, error: { message: "boom" } }));
    expect(await loadDiscoverMine(db, "m")).toBeNull();
  });
});
