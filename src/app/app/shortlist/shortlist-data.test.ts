import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { loadShortlist } from "./shortlist-data";

const target = (id: string, extra = {}) => ({
  id,
  profile_type: "vara",
  status: "active",
  hide_photo_until_accept: false,
  hide_from_cities: [],
  hide_from_communities: [],
  owner: { role: "member" },
  ...extra,
});

function fixture(blocksError = false, interestsError = false) {
  const targets = [
    target("public"),
    target("private-photo", { hide_photo_until_accept: true }),
    target("accepted", { hide_photo_until_accept: true }),
    target("blocked"),
    target("review", { status: "pending_review" }),
    target("hidden-city", { hide_from_cities: ["Mysuru"] }),
    target("closed", { status: "married" }),
    target("admin", { owner: { role: "admin" } }),
  ];
  const byTable: Record<string, unknown> = {
    profile_shortlists: { data: targets.map(({ id }) => ({ shortlisted_profile_id: id })) },
    profiles: { data: targets },
    interests: interestsError ? { error: { code: "XX000" } } : { data: [
      { from_profile_id: "accepted", to_profile_id: "mine", status: "accepted" },
      { from_profile_id: "private-photo", to_profile_id: "another-profile", status: "accepted" },
    ] },
    member_blocks: blocksError
      ? { error: { code: "XX000" } }
      : { data: [{ blocker_profile_id: "blocked", blocked_profile_id: "mine" }] },
    media: { data: [
      { profile_id: "public", storage_path: "primary.jpg" },
      { profile_id: "public", storage_path: "secondary.jpg" },
      { profile_id: "accepted", storage_path: "accepted.jpg" },
    ] },
  };
  const calls = vi.fn();
  const db = {
    from(table: string) {
      const query = {
        select: vi.fn().mockReturnThis(),
        eq(...args: unknown[]) { calls(table, "eq", ...args); return this; },
        in(...args: unknown[]) { calls(table, "in", ...args); return this; },
        or(...args: unknown[]) { calls(table, "or", ...args); return this; },
        order: vi.fn().mockReturnThis(),
        range: vi.fn().mockResolvedValue(byTable[table]),
        maybeSingle: vi.fn().mockResolvedValue({
          data: { profile_type: "vadhu", status: "active", current_city: "Mysuru" },
        }),
        then(resolve: (result: unknown) => void) { resolve(byTable[table]); },
      };
      return query;
    },
  } as unknown as SupabaseClient;
  return { db, calls };
}

describe("loadShortlist", () => {
  it("keeps unavailable saves removable without leaking profile names or URLs", async () => {
    const { db, calls } = fixture();
    const result = await loadShortlist(db, db, "mine");
    expect(result.ids).toHaveLength(8);
    expect([...result.profiles.keys()]).toEqual(["public", "private-photo", "accepted", "review"]);
    expect(result.photos.get("public")).toBe("primary.jpg");
    expect(calls).toHaveBeenCalledWith("interests", "or", "from_profile_id.eq.mine,to_profile_id.eq.mine");
    expect(calls).toHaveBeenCalledWith("media", "in", "profile_id", ["public", "accepted"]);
    expect(calls).toHaveBeenCalledWith("media", "eq", "status", "approved");
    expect(result.failed).toBe(false);
  });

  it("fails closed when blocks cannot load while preserving removal", async () => {
    const { db, calls } = fixture(true);
    const result = await loadShortlist(db, db, "mine");
    expect(result).toMatchObject({ failed: true, photos: new Map(), profiles: new Map() });
    expect(result.ids).toContain("blocked");
    expect(calls).not.toHaveBeenCalledWith("media", "eq", "status", "approved");
  });

  it("does not fetch private photos if the accepted pair cannot be checked", async () => {
    const { db, calls } = fixture(false, true);
    expect((await loadShortlist(db, db, "mine")).failed).toBe(true);
    expect(calls).toHaveBeenCalledWith("media", "in", "profile_id", ["public"]);
  });
});
