import { describe, expect, it, vi } from "vitest";
import { HOUSE_READY_SELECT, loadHouseReady, viewerEmailVerified } from "./house-ready";

describe("viewerEmailVerified", () => {
  it("accepts a verified timestamp or a signed-in email", () => {
    expect(viewerEmailVerified({ email_otp_verified_at: "2026-01-01" })).toBe(true);
    expect(viewerEmailVerified({ email: "a@gmail.com" })).toBe(true);
  });

  it("rejects an empty account", () => {
    expect(viewerEmailVerified({})).toBe(false);
    expect(viewerEmailVerified({ email: "", email_otp_verified_at: null })).toBe(false);
  });
});

describe("loadHouseReady", () => {
  it("reads a slim column list instead of select(*)", async () => {
    const select = vi.fn(() => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }));
    const mediaSelect = vi.fn(() => ({ eq: async () => ({ data: [] }) }));
    const supabase = {
      from: vi.fn((table: string) =>
        table === "profiles"
          ? { select }
          : { select: mediaSelect },
      ),
    };
    await loadHouseReady(supabase as never, "profile-1", true);
    expect(select).toHaveBeenCalledWith(HOUSE_READY_SELECT);
    expect(HOUSE_READY_SELECT).not.toContain("*");
  });
});
