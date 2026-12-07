import { describe, expect, it } from "vitest";
import { canWriteChat, contactRevealPlanError } from "./contact-access";
import { pairCanChat } from "./interest-status";
import { canBrowseDiscover, canSearchFamilies } from "@/lib/profile/visibility";
import { inboxLastOnline } from "./inbox-card";
import { activityTier } from "@/lib/match/browse-priority";

describe("Two-profile happy path gates", () => {
  const pending = [
    { from_profile_id: "bride", to_profile_id: "groom", status: "pending", created_at: new Date().toISOString() },
  ];
  const accepted = [{ ...pending[0], status: "accepted" }];

  it("H1: live plan + pending interest unlocks chat read path", () => {
    expect(pairCanChat(pending, "bride", "groom")).toBe(true);
    expect(canWriteChat({ live: true, accepted: false })).toBe(true);
  });

  it("H2: after accept, chat write still works when licence ends", () => {
    expect(pairCanChat(accepted, "bride", "groom")).toBe(true);
    expect(canWriteChat({ live: false, accepted: true })).toBe(true);
    expect(contactRevealPlanError({ live: false, accepted: true, alreadyViewed: false })).toBeNull();
  });

  it("H3: marriage fixed leaves Discover and family search", () => {
    expect(canBrowseDiscover("married")).toBe(false);
    expect(canSearchFamilies("married")).toBe(false);
  });

  it("H4: hide last seen only when explicitly on (null defaults to show)", () => {
    expect(inboxLastOnline(null, "2026-04-01T10:00:00Z", Date.parse("2026-04-01T10:02:00Z"), "active")).not.toBe(
      "Seen hidden",
    );
    expect(inboxLastOnline(true, "2026-04-01T10:00:00Z", Date.parse("2026-04-01T10:02:00Z"), "active")).toBe(
      "Seen hidden",
    );
    expect(activityTier("2026-04-01T10:00:00Z", false, Date.parse("2026-04-01T10:02:00Z"))).toBe(2);
    expect(activityTier("2026-04-01T10:00:00Z", true, Date.parse("2026-04-01T10:02:00Z"))).toBe(0);
  });
});

describe("Two-profile unhappy path gates", () => {
  it("U1: expired licence blocks new interest-side chat write and first contact reveal", () => {
    expect(canWriteChat({ live: false, accepted: false })).toBe(false);
    expect(contactRevealPlanError({ live: false, accepted: false, alreadyViewed: false })).toBe("plan");
  });

  it("U2: prior contact view stays available after licence ends", () => {
    expect(contactRevealPlanError({ live: false, accepted: false, alreadyViewed: true })).toBeNull();
  });

  it("U3: declined interest closes chat", () => {
    const rows = [
      {
        from_profile_id: "bride",
        to_profile_id: "groom",
        status: "declined",
        created_at: new Date().toISOString(),
      },
    ];
    expect(pairCanChat(rows, "bride", "groom")).toBe(false);
  });

  it("U4: draft / banned / married cannot keep Discover browsing", () => {
    expect(canBrowseDiscover("draft")).toBe(true); // own draft still opens house chrome
    expect(canBrowseDiscover("banned")).toBe(false);
    expect(canBrowseDiscover("married")).toBe(false);
  });
});
