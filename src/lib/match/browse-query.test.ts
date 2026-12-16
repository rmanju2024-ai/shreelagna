import { describe, expect, it, vi } from "vitest";
import { DISCOVER_SCAN_BATCH_SIZE, DISCOVER_SCAN_MAX_BATCHES, loadBrowsePhotoMap, loadDiscoverCandidates, loadDiscoverCustom, loadDiscoverPhotos, parseDiscoverPage } from "./browse-query";
import { EMPTY_BROWSE_FILTERS } from "./browse-filters";

function mediaDb(rows: Record<string, { path: string; primary?: boolean }[]>) {
  return {
    from: () => ({
      select: () => ({
        eq: (_col: string, value: string | boolean) => {
          if (value === "photo" || value === true) {
            return {
              eq: () => ({
                in: (_c: string, ids: string[]) => {
                  const data = ids.flatMap((id) =>
                    (rows[id] ?? []).map((row) => ({
                      profile_id: id,
                      storage_path: row.path,
                      is_primary: Boolean(row.primary),
                    })),
                  );
                  return Object.assign(Promise.resolve({ data, error: null }), {
                    order: () => Promise.resolve({ data, error: null }),
                  });
                },
              }),
              in: (_c: string, ids: string[]) => {
                const data = ids.flatMap((id) =>
                  (rows[id] ?? []).map((row) => ({
                    profile_id: id,
                    storage_path: row.path,
                    is_primary: Boolean(row.primary),
                  })),
                );
                const result = Promise.resolve({ data, error: null });
                return Object.assign(result, {
                  order: () => Promise.resolve({ data, error: null }),
                });
              },
            };
          }
          return {
            eq: () => ({ in: () => Promise.resolve({ data: [], error: null }) }),
            in: () => Promise.resolve({ data: [], error: null }),
          };
        },
      }),
    }),
  };
}

describe("loadBrowsePhotoMap", () => {
  it("uses primary photos and fills missing from the rest", async () => {
    const map = await loadBrowsePhotoMap(
      mediaDb({
        a: [{ path: "a1.jpg" }, { path: "a2.jpg", primary: true }],
        b: [{ path: "b1.jpg" }],
      }),
      ["a", "b"],
    );
    expect(map.get("a")).toBe("a2.jpg");
    expect(map.get("b")).toBe("b1.jpg");
  });
});

describe("Discover photos", () => {
  it("uses only explicit opt-out or working-pair acceptance; missing flags or pending interest stay locked", async () => {
    const rpc = vi.fn(async () => ({
      data: [
        { id: "open", hideUntilAccept: false, accepted: false, paths: ["1.jpg", "2.jpg", "2.jpg", "3.jpg", "4.jpg"] },
        { id: "pending", hideUntilAccept: true, accepted: false, paths: [] },
        { id: "accepted", hideUntilAccept: true, accepted: true, paths: ["shared.jpg"] },
        { id: "missing", accepted: true, paths: [] },
      ], error: null,
    }));
    await expect(loadDiscoverPhotos(rpc, "me", ["open", "pending", "accepted", "missing"])).resolves.toEqual(
      new Map([["open", ["1.jpg", "2.jpg"]], ["accepted", ["shared.jpg"]]]),
    );
    expect(rpc).toHaveBeenCalledOnce();
  });

  it("does not fall back when the privacy query fails", async () => {
    const rpc = vi.fn(async () => ({ data: null, error: "unavailable" }));
    await expect(loadDiscoverPhotos(rpc, "me", ["a"])).resolves.toEqual(new Map());
    expect(rpc).toHaveBeenCalledOnce();
  });
});

describe("Discover paging", () => {
  const rows = Array.from({ length: 250 }, (_, index) => ({ id: `${index}`, created_at: "2020-01-01" }));

  it("loads View all pages in parallel after the first, and bounds preview to one batch", async () => {
    const rpc = vi.fn(async (_name: string, args: { p_page?: number }) => {
      const page = args.p_page ?? 1;
      return { data: { rows: rows.slice((page - 1) * 100, page * 100) }, error: null };
    });
    const visit = vi.fn();
    expect(await loadDiscoverCandidates(rpc, "me", true, visit)).toBe(true);
    expect(visit.mock.calls.flat(2)).toEqual(rows);
    expect(rpc).toHaveBeenCalledWith("discover_page", { p_mine: "me", p_limit: 100, p_page: 2 });
  });

  it("falls back to the keyset scan when the database ignores p_page", async () => {
    const rpc = vi.fn()
      .mockResolvedValueOnce({ data: { rows: rows.slice(0, 100) }, error: null })
      .mockResolvedValueOnce({ data: { rows: rows.slice(0, 100) }, error: null })
      .mockResolvedValueOnce({ data: { rows: rows.slice(100, 200) }, error: null })
      .mockResolvedValueOnce({ data: { rows: rows.slice(200) }, error: null });
    const visit = vi.fn();
    expect(await loadDiscoverCandidates(rpc, "me", true, visit)).toBe(true);
    expect(visit.mock.calls.flat(2).map((row: { id: string }) => row.id)).toEqual(rows.map((row) => row.id));
    expect(rpc.mock.calls[2]).toEqual(["discover_page", {
      p_mine: "me", p_limit: 100, p_after_created: "2020-01-01", p_after_id: "99",
    }]);
    rpc.mockClear().mockResolvedValueOnce({ data: { rows: rows.slice(0, 48) }, error: null });
    expect(await loadDiscoverCandidates(rpc, "me", false, visit)).toBe(true);
    expect(rpc).toHaveBeenCalledOnce();
  });


    it("stops View all after the max ranking batches", async () => {
    const rpc = vi.fn(async (_name: string, args: { p_after_id?: string }) => {
      const start = args.p_after_id ? Number(args.p_after_id) + 1 : 0;
      return {
        data: {
          rows: Array.from({ length: DISCOVER_SCAN_BATCH_SIZE }, (_, index) => ({ id: String(start + index),
            created_at: "2020-01-01",
          })),
        },
        error: null,
      };
    });
    expect(await loadDiscoverCandidates(rpc, "me", true, vi.fn())).toBe(true);
    expect(rpc).toHaveBeenCalledTimes(DISCOVER_SCAN_MAX_BATCHES);
  });

it("does not treat a failed second batch as the full result", async () => {
    const rpc = vi.fn().mockResolvedValueOnce({ data: { rows: rows.slice(0, 100) }, error: null })
      .mockResolvedValueOnce({ data: null, error: "unavailable" });
    expect(await loadDiscoverCandidates(rpc, "me", true, vi.fn())).toBe(false);
  });

  it("uses the database's exact custom count and clamped page", async () => {
    const rpc = vi.fn(async () => ({ data: { rows: rows.slice(100, 101), page: 11, total: 101 }, error: null }));
    const filters = { ...EMPTY_BROWSE_FILTERS, city: ["Mysuru"] };
    expect(await loadDiscoverCustom(rpc, "me", filters, 12)).toEqual({
      rows: rows.slice(100, 101), info: { total: 101, page: 11, pageSize: 10 },
    });
    expect(rpc).toHaveBeenCalledWith("discover_page", {
      p_mine: "me", p_filters: filters, p_page: 12, p_limit: 10, p_exact: true,
    });
    expect(parseDiscoverPage("9999999999")).toBe(2_147_483_647);
    expect(parseDiscoverPage("2z")).toBe(1);
  });

  it("still lists a page when the database total and row count disagree", async () => {
    const rpc = vi.fn(async () => ({ data: { rows: rows.slice(0, 10), page: 3, total: 2 }, error: null }));
    await expect(loadDiscoverCustom(rpc, "me", EMPTY_BROWSE_FILTERS, 1)).resolves.toMatchObject({
      rows: rows.slice(0, 10),
      info: { pageSize: 10 },
    });
  });

  it("sends empty advanced filters as {} so discover_page skips facets", async () => {
    const rpc = vi.fn(async () => ({ data: { rows: rows.slice(0, 1), page: 1, total: 1 }, error: null }));
    expect(await loadDiscoverCustom(rpc, "me", EMPTY_BROWSE_FILTERS, 1)).toEqual({
      rows: rows.slice(0, 1), info: { total: 1, page: 1, pageSize: 10 },
    });
    expect(rpc).toHaveBeenCalledWith("discover_page", {
      p_mine: "me", p_filters: {}, p_page: 1, p_limit: 10, p_exact: true,
    });
  });
});
