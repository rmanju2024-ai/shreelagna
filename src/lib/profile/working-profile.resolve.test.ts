import { beforeEach, describe, expect, it, vi } from "vitest";

const deps = vi.hoisted(() => ({
  listOwnProfiles: vi.fn(),
}));

vi.mock("@/lib/profile/own-profile", () => ({
  listOwnProfiles: deps.listOwnProfiles,
}));

vi.mock("next/server", () => ({
  after: (fn: () => void) => fn(),
}));

import { requireWorkingProfile, resolveWorkingProfile } from "./working-profile";

beforeEach(() => {
  vi.resetAllMocks();
});

describe("resolveWorkingProfile", () => {
  it("soft-fails profile DB errors instead of pretending there are no profiles", async () => {
    deps.listOwnProfiles.mockRejectedValueOnce(new Error("db down"));
    await expect(resolveWorkingProfile({} as never, { id: "u1", active_profile_id: null })).resolves.toEqual({
      ok: false,
      reason: "error",
    });
  });

  it("returns none when the member truly has no profiles", async () => {
    deps.listOwnProfiles.mockResolvedValueOnce([]);
    await expect(resolveWorkingProfile({} as never, { id: "u1", active_profile_id: null })).resolves.toEqual({
      ok: false,
      reason: "none",
    });
  });

  it("returns the only profile", async () => {
    deps.listOwnProfiles.mockResolvedValueOnce([{ id: "p1" }]);
    await expect(
      resolveWorkingProfile({} as never, { id: "u1", active_profile_id: "p1" }),
    ).resolves.toMatchObject({
      ok: true,
      id: "p1",
    });
  });
});

describe("requireWorkingProfile", () => {
  it("throws on lookup failure instead of sending members to create a profile", async () => {
    deps.listOwnProfiles.mockRejectedValueOnce(new Error("db down"));
    await expect(requireWorkingProfile({} as never, { id: "u1", active_profile_id: null })).rejects.toThrow(
      /Could not load your profiles/i,
    );
  });
});
