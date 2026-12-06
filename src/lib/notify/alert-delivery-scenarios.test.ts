import { beforeEach, describe, expect, it, vi } from "vitest";
import { shouldDeliverProfileViewAlert } from "@/lib/match/profile-settings";
import { shouldDeliverHouseChannels } from "@/lib/notify/push-payload";
import {
  interestReceivedCopy,
  profileShortlistedCopy,
  profileViewedCopy,
} from "@/lib/match/alert-copy";

/**
 * Who may receive member dating alerts.
 * Happy = live member listing with prefs on.
 * Unhappy = desk login, parked/hidden listing, muted prefs, or family chat.
 */
describe("alert delivery scenarios", () => {
  describe("happy path — live member may be notified", () => {
    it("allows profile-view alerts for an active member listing with prefs on", () => {
      expect(
        shouldDeliverProfileViewAlert({
          notifyPref: true,
          profileStatus: "active",
          ownerRole: "member",
        }),
      ).toBe(true);
      expect(
        shouldDeliverProfileViewAlert({
          notifyPref: undefined,
          profileStatus: "active",
          ownerRole: "member",
        }),
      ).toBe(true);
    });

    it("keeps dating alert kinds on house channels (push / WhatsApp)", () => {
      expect(shouldDeliverHouseChannels("profile_view")).toBe(true);
      expect(shouldDeliverHouseChannels("shortlist")).toBe(true);
      expect(shouldDeliverHouseChannels("interest")).toBe(true);
      expect(shouldDeliverHouseChannels("interest_received")).toBe(true);
      expect(shouldDeliverHouseChannels("match")).toBe(true);
    });

    it("names the viewer / actor in copy so the banner is about the right person", () => {
      expect(profileViewedCopy("Chinnamma")).toEqual({
        kind: "profile_view",
        title: "Chinnamma",
        body: "Chinnamma viewed your profile.",
      });
      expect(profileShortlistedCopy("Chinnamma").body).toBe("Chinnamma shortlisted your profile.");
      expect(interestReceivedCopy("you", "Chinnamma").body).toMatch(/Chinnamma/);
    });
  });

  describe("unhappy path — must not ring", () => {
    it.each([
      ["admin owner", { notifyPref: true, profileStatus: "active", ownerRole: "admin" }],
      ["service owner", { notifyPref: true, profileStatus: "active", ownerRole: "service" }],
      ["hidden parked listing", { notifyPref: true, profileStatus: "hidden", ownerRole: "member" }],
      ["draft listing", { notifyPref: true, profileStatus: "draft", ownerRole: "member" }],
      ["pending review", { notifyPref: true, profileStatus: "pending_review", ownerRole: "member" }],
      ["on hold", { notifyPref: true, profileStatus: "on_hold", ownerRole: "member" }],
      ["banned", { notifyPref: true, profileStatus: "banned", ownerRole: "member" }],
      ["muted prefs", { notifyPref: false, profileStatus: "active", ownerRole: "member" }],
      ["admin + hidden (desk park)", { notifyPref: true, profileStatus: "hidden", ownerRole: "admin" }],
    ] as const)("blocks profile-view when %s", (_label, input) => {
      expect(shouldDeliverProfileViewAlert(input)).toBe(false);
    });

    it("never sends family chat onto house push / WhatsApp channels", () => {
      expect(shouldDeliverHouseChannels("chat")).toBe(false);
    });
  });
});

const mocks = vi.hoisted(() => ({
  role: "member" as string | null,
  push: vi.fn(async () => 1),
  channel: vi.fn(async () => undefined),
  notifyConfigured: vi.fn(() => true),
}));

vi.mock("@/lib/supabase/server", () => ({
  createServiceClient: () => ({
    from(table: string) {
      if (table === "app_users") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: { id: "u1", role: mocks.role, notify_whatsapp: true },
              }),
            }),
          }),
        };
      }
      if (table === "profiles") {
        return {
          select: () => ({
            eq: () => ({
              order: () => ({
                limit: () => ({
                  maybeSingle: async () => ({
                    data: {
                      subject_mobile: "+919999999999",
                      phone_otp_verified_at: "2026-01-01",
                    },
                  }),
                }),
              }),
            }),
          }),
        };
      }
      return {
        select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }),
      };
    },
  }),
}));

vi.mock("@/lib/notify/web-push", () => ({
  sendWebPushesToUser: (...args: unknown[]) => mocks.push(...args),
}));

vi.mock("@/lib/notify/channel", () => ({
  notifyConfigured: () => mocks.notifyConfigured(),
  sendChannelAlert: (...args: unknown[]) => mocks.channel(...args),
}));

vi.mock("@/lib/notify/arattai", () => ({
  toArattaiMobile: (value: string | null | undefined) =>
    value ? String(value).replace(/\D/g, "") : null,
}));

describe("deliverHouseNotice recipient gates", () => {
  beforeEach(() => {
    mocks.role = "member";
    mocks.push.mockClear().mockResolvedValue(1);
    mocks.channel.mockClear();
    mocks.notifyConfigured.mockReturnValue(true);
  });

  it("happy: pushes a profile-view banner to a member", async () => {
    const { deliverHouseNotice } = await import("./deliver");
    await deliverHouseNotice({
      userId: "member-1",
      kind: "profile_view",
      title: "Chinnamma",
      body: "Chinnamma viewed your profile.",
      href: "/browse/chinnamma",
    });
    expect(mocks.push).toHaveBeenCalledWith(
      "member-1",
      expect.objectContaining({
        title: "Chinnamma",
        body: "Chinnamma viewed your profile.",
        kind: "profile_view",
      }),
    );
    expect(mocks.channel).not.toHaveBeenCalled();
  });

  it.each(["admin", "service"] as const)("unhappy: never pushes dating alerts to a %s login", async (role) => {
    mocks.role = role;
    const { deliverHouseNotice } = await import("./deliver");
    await deliverHouseNotice({
      userId: "desk-1",
      kind: "profile_view",
      title: "Chinnamma",
      body: "Chinnamma viewed your profile.",
      href: "/browse/chinnamma",
    });
    expect(mocks.push).not.toHaveBeenCalled();
    expect(mocks.channel).not.toHaveBeenCalled();
  });

  it("unhappy: skips family chat even for members", async () => {
    const { deliverHouseNotice } = await import("./deliver");
    await deliverHouseNotice({
      userId: "member-1",
      kind: "chat",
      title: "New message",
      body: "Hello",
      href: "/app/chat/1",
    });
    expect(mocks.push).not.toHaveBeenCalled();
    expect(mocks.channel).not.toHaveBeenCalled();
  });

  it("happy: falls back to WhatsApp when web push sends nothing", async () => {
    mocks.push.mockResolvedValue(0);
    const { deliverHouseNotice } = await import("./deliver");
    await deliverHouseNotice({
      userId: "member-1",
      kind: "shortlist",
      title: "Rohan",
      body: "Rohan shortlisted your profile.",
      href: "/browse/rohan",
      mobileHint: "+919888877776",
    });
    expect(mocks.push).toHaveBeenCalled();
    expect(mocks.channel).toHaveBeenCalled();
  });
});
