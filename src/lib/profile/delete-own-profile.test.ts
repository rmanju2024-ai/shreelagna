import { beforeEach, describe, expect, it, vi } from "vitest";
import { performOwnProfileDelete } from "./delete-own-profile";

const mocks = vi.hoisted(() => ({
  gate: vi.fn(),
  writeAudit: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("@/lib/auth/member-gate", () => ({ loadMemberGate: mocks.gate }));
vi.mock("@/lib/desk/audit", () => ({ writeAudit: mocks.writeAudit }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));

function form(profileId = "p1", confirmation = "DELETE") {
  const data = new FormData();
  data.set("profile_id", profileId);
  data.set("confirmation", confirmation);
  return data;
}

function thenable<T extends object>(target: T, result: unknown) {
  return Object.assign(target, {
    then: (resolve: (value: unknown) => void, reject?: (reason: unknown) => void) =>
      Promise.resolve(result).then(resolve, reject),
  });
}

describe("performOwnProfileDelete", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("rejects a missing confirmation without touching the listing", async () => {
    const from = vi.fn();
    mocks.gate.mockResolvedValue({
      ok: true,
      me: { id: "u1", role: "member" },
      supabase: { from },
      usingService: true,
    });
    await expect(performOwnProfileDelete(form("p1", "nope"))).resolves.toEqual({
      ok: false,
      error: "Type DELETE to confirm.",
    });
    expect(from).not.toHaveBeenCalled();
  });

  it("still deletes when storage cleanup fails", async () => {
    let profileReads = 0;
    const profiles = thenable(
      {
        select: vi.fn(() => profiles),
        eq: vi.fn(() => profiles),
        delete: vi.fn(() => profiles),
        maybeSingle: vi.fn(() => {
          profileReads += 1;
          if (profileReads === 1) return Promise.resolve({ data: { id: "p1", created_by: "u1" } });
          if (profileReads === 2) return Promise.resolve({ data: { id: "p1" } });
          return Promise.resolve({ data: null });
        }),
      },
      { data: [] },
    );
    const media = thenable(
      {
        select: vi.fn(() => media),
        eq: vi.fn(() => media),
      },
      { data: [{ storage_path: "p1/a.jpg" }], error: null },
    );
    const appUsers = thenable(
      {
        update: vi.fn(() => appUsers),
        eq: vi.fn(() => appUsers),
      },
      { error: null },
    );
    const remove = vi.fn().mockResolvedValue({ error: { message: "missing" } });
    mocks.gate.mockResolvedValue({
      ok: true,
      me: { id: "u1", role: "member", active_profile_id: "p1" },
      supabase: {
        from: vi.fn((table: string) => (table === "media" ? media : table === "app_users" ? appUsers : profiles)),
        storage: { from: () => ({ remove }) },
      },
      usingService: true,
    });
    await expect(performOwnProfileDelete(form())).resolves.toEqual({ ok: true });
    expect(remove).toHaveBeenCalled();
    expect(profiles.delete).toHaveBeenCalled();
  });
});
