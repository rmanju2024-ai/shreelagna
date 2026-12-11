import { describe, expect, it, vi } from "vitest";
import {
  fetchAdminUserIds,
  ownerIsAdmin,
  profilesStaffCanList,
  staffAdminFilterFailed,
} from "./admin-ids";

describe("desk admin ids", () => {
  it("happy: returns admin user ids for staff filters", async () => {
    const ids = await fetchAdminUserIds({
      from: () => ({
        select: () => ({
          eq: async () => ({ data: [{ id: "a1" }, { id: "a2" }], error: null }),
        }),
      }),
    });
    expect(ids).toBeInstanceOf(Set);
    expect([...(ids as Set<string>)]).toEqual(["a1", "a2"]);
    expect(ownerIsAdmin("a1", ids as Set<string>)).toBe(true);
    expect(
      profilesStaffCanList(
        [
          { created_by: "a1" },
          { created_by: "member" },
        ],
        ids as Set<string>,
        false,
      ),
    ).toEqual([{ created_by: "member" }]);
    expect(staffAdminFilterFailed(ids, false)).toBe(false);
  });

  it("unhappy: fail-closed with null so Desk cannot leak admin-owned rows", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const ids = await fetchAdminUserIds({
      from: () => ({
        select: () => ({
          eq: async () => ({ data: null, error: { message: "boom" } }),
        }),
      }),
    });
    expect(ids).toBeNull();
    expect(staffAdminFilterFailed(ids, false)).toBe(true);
    expect(staffAdminFilterFailed(ids, true)).toBe(false);

    const thrown = await fetchAdminUserIds({
      from: () => ({
        select: () => ({
          eq: async () => {
            throw new Error("network");
          },
        }),
      }),
    });
    expect(thrown).toBeNull();
    expect(staffAdminFilterFailed(thrown, false)).toBe(true);
    spy.mockRestore();
  });

  it("edge: empty admin roster is a valid filter, not a failure", async () => {
    const ids = await fetchAdminUserIds({
      from: () => ({
        select: () => ({
          eq: async () => ({ data: [], error: null }),
        }),
      }),
    });
    expect(ids).toBeInstanceOf(Set);
    expect((ids as Set<string>).size).toBe(0);
    expect(staffAdminFilterFailed(ids, false)).toBe(false);
  });
});
