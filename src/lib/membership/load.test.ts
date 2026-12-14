import { describe, expect, it, vi } from "vitest";
import { fetchPaidMembership, fetchPendingPlanCode, loadInterestQuota, loadMembership } from "./load";

function query(data: unknown = null) {
  const chain = {
    select: vi.fn(() => chain),
    eq: vi.fn(() => chain),
    not: vi.fn(() => chain),
    order: vi.fn(() => chain),
    limit: vi.fn(() => chain),
    maybeSingle: vi.fn().mockResolvedValue({ data }),
  };
  return chain;
}

describe("profile membership loading", () => {
  it("uses the owned profile's creation date when the caller supplied only an id", async () => {
    const profiles = query({ created_at: "2020-01-01T00:00:00Z" });
    const memberships = query();
    const db = { from: vi.fn((table) => table === "profiles" ? profiles : memberships) };

    await expect(loadMembership(db, { id: "owner", welcome_started_at: new Date().toISOString() }, { id: "older" }))
      .resolves.toMatchObject({ live: false, lapsed: true });
    expect(profiles.eq.mock.calls).toEqual([["id", "older"], ["created_by", "owner"]]);
  });

  it("keeps a historical paid lookup scoped and excludes requests without a paid end date", async () => {
    const active = query();
    const cancelled = query();
    const db = { from: vi.fn().mockReturnValueOnce(active).mockReturnValueOnce(cancelled) };

    await expect(fetchPaidMembership(db, "owner", "profile")).resolves.toBeNull();
    expect(active.eq.mock.calls).toEqual([["user_id", "owner"], ["status", "active"], ["profile_id", "profile"]]);
    expect(cancelled.eq.mock.calls).toEqual([["user_id", "owner"], ["status", "cancelled"], ["profile_id", "profile"]]);
    expect(cancelled.not).toHaveBeenCalledWith("ends_at", "is", null);
  });

  it("does not reuse a paid plan from another listing on the same login", async () => {
    const db = { from: vi.fn() };
    await expect(fetchPaidMembership(db, "owner", null)).resolves.toBeNull();
    expect(db.from).not.toHaveBeenCalled();
  });

  it("does not borrow another profile's pending request", async () => {
    const db = { from: vi.fn() };
    await expect(fetchPendingPlanCode(db, "owner", null)).resolves.toBeNull();
    expect(db.from).not.toHaveBeenCalled();
  });

  it("does not read usage or apply add-on slots to an expired membership", async () => {
    const db = { from: vi.fn() };
    await expect(loadInterestQuota(db, { id: "owner" }, {
      kind: "none", live: false, lapsed: true, label: "Licence ended", until: null, daysLeft: 0, planCode: "gold",
    }, ["profile"])).resolves.toMatchObject({ used: 0, left: 0, canSend: false, touchedIds: [] });
    expect(db.from).not.toHaveBeenCalled();
  });
});
