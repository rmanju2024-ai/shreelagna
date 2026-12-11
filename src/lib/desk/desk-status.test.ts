import { describe, expect, it } from "vitest";
import {
  deskMarriageFixedPatch,
  deskProfileStatusLabel,
  deskStatusDeniedReason,
  isDeskProfileStatusOp,
} from "./desk-status";
import { canClaimDeskWork, canEditDeskWork, deskClaimHint } from "./claim";
import { canBrowseDiscover, canSearchFamilies } from "@/lib/profile/visibility";

describe("Desk happy path gates", () => {
  it("D-H1: assignee can edit claimed profile work", () => {
    expect(canClaimDeskWork("profile", "pending_review")).toBe(true);
    expect(canEditDeskWork("staff-1", "staff-1")).toBe(true);
    expect(deskClaimHint("staff-1", "staff-1")).toBeNull();
  });

  it("D-H2: on_hold blocks family search but stays on Discover chrome", () => {
    expect(canBrowseDiscover("on_hold")).toBe(true);
    expect(canSearchFamilies("on_hold")).toBe(false);
  });

  it("D-H3: marriage fixed stamps desk source columns", () => {
    expect(isDeskProfileStatusOp("married")).toBe(true);
    expect(deskProfileStatusLabel("married")).toBe("Marriage fixed");
    const patch = deskMarriageFixedPatch("Found through house");
    expect(patch.marriage_source).toBe("desk");
    expect(patch.marriage_note).toBe("Found through house");
    expect(typeof patch.marriage_fixed_at).toBe("string");
  });

  it("D-H3b: blank marriage notes clear the note column", () => {
    expect(deskMarriageFixedPatch("   ")).toMatchObject({ marriage_source: "desk", marriage_note: null });
    expect(deskMarriageFixedPatch(null).marriage_note).toBeNull();
  });

  it("D-H4: active release is a valid status op", () => {
    expect(isDeskProfileStatusOp("active")).toBe(true);
    expect(deskProfileStatusLabel("on_hold")).toBe("On hold");
  });
});

describe("Desk unhappy path gates", () => {
  it("D-U1: unassigned / wrong assignee / stale version are denied", () => {
    expect(deskStatusDeniedReason({ assignedTo: null, meId: "s1", versionMatch: true })).toBe("unassigned");
    expect(deskStatusDeniedReason({ assignedTo: "other", meId: "s1", versionMatch: true })).toBe("held");
    expect(deskStatusDeniedReason({ assignedTo: "s1", meId: "s1", versionMatch: false })).toBe("stale");
    expect(deskStatusDeniedReason({ assignedTo: "s1", meId: "s1", versionMatch: true })).toBeNull();
  });

  it("D-U2: claim hints match denied messages", () => {
    expect(deskClaimHint(null, "s1")).toMatch(/Take this first/i);
    expect(deskClaimHint("other", "s1")).toMatch(/Only the assigned/i);
  });

  it("D-U3: closed tickets/safety stop claims; profiles stay claimable", () => {
    expect(canClaimDeskWork("ticket", "done")).toBe(false);
    expect(canClaimDeskWork("profile", "active")).toBe(true);
    expect(canClaimDeskWork("profile", "married")).toBe(true);
  });

  it("D-U4: married / banned leave Discover search", () => {
    expect(canBrowseDiscover("married")).toBe(false);
    expect(canBrowseDiscover("banned")).toBe(false);
    expect(canSearchFamilies("married")).toBe(false);
  });
});

describe("Desk audit / change-log expectations", () => {
  it("records status label pairs for Field history", () => {
    expect(deskProfileStatusLabel("pending_review")).toBe("In review");
    expect(deskProfileStatusLabel("active")).toBe("Live");
  });

  it("denied reasons map to audit metadata values", () => {
    expect(["unassigned", "held", "stale"]).toContain(
      deskStatusDeniedReason({ assignedTo: null, meId: "s1", versionMatch: true }),
    );
  });
});
