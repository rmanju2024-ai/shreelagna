import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  service: null as null | object,
}));

vi.mock("@/lib/supabase/server", () => ({
  createServiceClient: () => mocks.service,
}));

describe("parkHouseProfiles", () => {
  beforeEach(() => {
    mocks.service = null;
  });

  it("happy desk login: hides listings and mutes profile-view alerts", async () => {
    const { parkHouseProfiles } = await import("./house-account");
    const profileUpdates: Record<string, unknown>[] = [];
    const userUpdates: Record<string, unknown>[] = [];
    const db = {
      from(table: string) {
        return {
          update(payload: Record<string, unknown>) {
            const run = async () => {
              if (table === "profiles") profileUpdates.push(payload);
              if (table === "app_users") userUpdates.push(payload);
              return {};
            };
            return {
              eq() {
                return {
                  neq: () => run(),
                  then: (resolve: (value: unknown) => void, reject?: (reason: unknown) => void) =>
                    run().then(resolve, reject),
                };
              },
            };
          },
        };
      },
    };
    await parkHouseProfiles(db as never, "admin-1", "admin");
    expect(profileUpdates).toEqual([
      expect.objectContaining({ status: "hidden", notify_profile_views: false }),
    ]);
    expect(userUpdates).toEqual([expect.objectContaining({ active_profile_id: null })]);
  });

  it("unhappy: member login is left alone", async () => {
    const { parkHouseProfiles } = await import("./house-account");
    const updates: Record<string, unknown>[] = [];
    const db = {
      from() {
        return {
          update(payload: Record<string, unknown>) {
            updates.push(payload);
            return { eq: () => ({ neq: async () => ({}) }) };
          },
        };
      },
    };
    await parkHouseProfiles(db as never, "member-1", "member");
    expect(updates).toHaveLength(0);
  });
});
