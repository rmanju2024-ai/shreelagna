import { createClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { loadMediaQueue } from "./queue";

const time = "2030-01-02T03:04:05.001234+00:00";
const rows = Array.from({ length: 81 }, (_, index) => ({
  id: `00000000-0000-0000-0000-${String(index + 1).padStart(12, "0")}`,
  created_at: time,
  profile_id: "profile",
  kind: "photo",
  review_reason: null,
  profile: { subject_full_name: "Test", member_code: "MC-1", status: index % 2 ? "on_hold" : "active" },
}));

function fixture(data: object, status = 200) {
  const fetch = vi.fn<typeof globalThis.fetch>(async () => Response.json(data, { status }));
  const db = createClient("https://fixture.invalid", "fixture-key", { global: { fetch } });
  const url = () => new URL(String(fetch.mock.calls[0][0]));
  return { db, url };
}

describe("Desk Media queue", () => {
  it("requests pending media on live and held profiles before applying its range", async () => {
    const { db, url } = fixture(rows);
    const result = await loadMediaQueue(db, {});
    expect(url().pathname).toBe("/rest/v1/media");
    const params = url().searchParams;
    expect(params.get("select")).toContain("profile:profiles!inner(");
    expect(params.get("profile.status")).toBe("in.(active,on_hold)");
    expect(params.get("status")).toBe("eq.pending");
    expect(params.get("order")).toBe("created_at.asc,id.asc");
    expect(params.get("offset")).toBe("0");
    expect(params.get("limit")).toBe("81");
    expect(result).toMatchObject({ loaded: true, rows: rows.slice(0, 80), previous: null });
    if (!result.loaded || !result.next) throw new Error("Missing next page");
    const next = new URL(result.next, "https://fixture.invalid");
    expect(next.pathname).toBe("/desk/profiles");
    expect(next.searchParams.get("status")).toBe("uploads");
    expect(next.searchParams.get("after")).toBe(`${time},${rows[79].id}`);
  });

  it("uses both timestamp and id for stable forward and backward pages", async () => {
    const after = fixture(rows.slice(80));
    const forward = await loadMediaQueue(after.db, { after: `${time},${rows[79].id}` });
    expect(after.url().searchParams.get("or"))
      .toBe(`(created_at.gt.${time},and(created_at.eq.${time},id.gt.${rows[79].id}))`);
    expect(forward).toMatchObject({ loaded: true, rows: rows.slice(80), next: null });

    const before = fixture(rows.slice(0, 80).reverse());
    const backward = await loadMediaQueue(before.db, { before: `${time},${rows[80].id}` });
    expect(before.url().searchParams.get("or"))
      .toBe(`(created_at.lt.${time},and(created_at.eq.${time},id.lt.${rows[80].id}))`);
    expect(before.url().searchParams.get("order")).toBe("created_at.desc,id.desc");
    expect(backward).toMatchObject({ loaded: true, rows: rows.slice(0, 80), previous: null });
  });

  it("distinguishes a read failure from an empty queue and ignores malformed cursors", async () => {
    const bad = fixture({ message: "read failed" }, 500);
    expect(await loadMediaQueue(bad.db, {})).toEqual({ loaded: false });
    const empty = fixture([]);
    expect(await loadMediaQueue(empty.db, { after: `${time},${rows[0].id},status.eq.approved` }))
      .toMatchObject({ loaded: true, rows: [], hasCursor: false });
    expect(empty.url().searchParams.get("or")).toBeNull();
  });
});
