import { describe, expect, it, vi } from "vitest";
import { fetchAdminUserIds, ownerIsAdmin, profilesStaffCanList } from "./admin-ids";

describe("desk admin ids", () => {
  it("happy: returns admin user ids for staff filters", async () => {
    const ids = await fetchAdminUserIds({
      from: () => ({
        select: () => ({
          eq: async () => ({ data: [{ id: "a1" }, { id: "a2" }], error: null }),
        }),
      }),
    });
    expect([...ids]).toEqual(["a1", "a2"]);
    expect(ownerIsAdmin("a1", ids)).toBe(true);
    expect(
      profilesStaffCanList(
        [
          { created_by: "a1" },
          { created_by: "member" },
        ],
        ids,
        false,
      ),
    ).toEqual([{ created_by: "member" }]);
  });

  it("unhappy: soft-fails to an empty set instead of crashing Desk", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const ids = await fetchAdminUserIds({
      from: () => ({
        select: () => ({
          eq: async () => ({ data: null, error: { message: "boom" } }),
        }),
      }),
    });
    expect(ids.size).toBe(0);
    const thrown = await fetchAdminUserIds({
      from: () => ({
        select: () => ({
          eq: async () => {
            throw new Error("network");
          },
        }),
      }),
    });
    expect(thrown.size).toBe(0);
    spy.mockRestore();
  });
});
