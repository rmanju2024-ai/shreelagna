import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ from: vi.fn(), service: vi.fn(), revalidate: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({
  getAuth: async () => ({ supabase: { from: mocks.from }, user: { id: "owner" } }),
  ensureAppUser: async () => ({ id: "owner" }),
}));
vi.mock("@/lib/supabase/server", () => ({ createServiceClient: () => ({ from: mocks.service }) }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidate }));
import { markMarriageFixed } from "./mark-marriage";

const initial = { ok: false, error: "" } as const;
function form() {
  const data = new FormData();
  data.set("profile_id", "mine");
  data.set("partner_code", "other");
  return data;
}

function configure(status: string, saved: { id: string } | null = { id: "mine" }, accepted = true) {
  const profile = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    update: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn().mockResolvedValueOnce({ data: { id: "mine", status } }).mockResolvedValue({ data: saved }),
  };
  mocks.from.mockReturnValue(profile);
  const partner = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    or: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn().mockResolvedValue({ data: { id: "partner" } }),
    limit: vi.fn().mockResolvedValue({ data: accepted ? [{ id: "interest" }] : [] }),
  };
  mocks.service.mockReturnValue(partner);
  return profile;
}

beforeEach(() => vi.resetAllMocks());

describe("mark marriage fixed", () => {
  it("only updates the member's own listing even when a partner is named", async () => {
    const profile = configure("active");
    await expect(markMarriageFixed(initial, form())).resolves.toEqual({ ok: true });
    expect(profile.update).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      status: "married", marriage_partner_id: "partner",
    }));
    expect(profile.eq).toHaveBeenCalledWith("created_by", "owner");
    expect(profile.eq).toHaveBeenCalledWith("status", "active");
    expect(mocks.revalidate).toHaveBeenCalledWith("/app/settings/closing");
  });

  it("does not rewrite a closed or previously submitted profile", async () => {
    const closed = configure("banned");
    await expect(markMarriageFixed(initial, form())).resolves.toMatchObject({ ok: false });
    expect(closed.update).not.toHaveBeenCalled();
    const already = configure("married");
    await expect(markMarriageFixed(initial, form())).resolves.toEqual({ ok: true });
    expect(already.update).not.toHaveBeenCalled();
  });

  it("requires an accepted interest and does not claim success after a lost update", async () => {
    const unaccepted = configure("active", { id: "mine" }, false);
    await expect(markMarriageFixed(initial, form())).resolves.toMatchObject({ ok: false });
    expect(unaccepted.update).not.toHaveBeenCalled();
    configure("active", null);
    await expect(markMarriageFixed(initial, form())).resolves.toMatchObject({ ok: false });
    expect(mocks.revalidate).not.toHaveBeenCalled();
  });
});
