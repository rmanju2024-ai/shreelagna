import { describe, expect, it } from "vitest";
import {
  canBrowseDiscover,
  canSearchFamilies,
  canViewProfile,
  isListedProfileStatus,
  isPublicProfileStatus,
  oppositeType,
  profileUnavailableCopy,
  profileUnavailableReason,
} from "./visibility";

describe("visibility", () => {
  it("maps vadhu to vara and back", () => {
    expect(oppositeType("vadhu")).toBe("vara");
    expect(oppositeType("vara")).toBe("vadhu");
  });

  it("lets a vadhu view an active vara only", () => {
    expect(
      canViewProfile({
        viewerType: "vadhu",
        viewerStatus: "active",
        targetType: "vara",
        targetStatus: "active",
        isOwner: false,
        isStaff: false,
      }),
    ).toBe(true);
    expect(
      canViewProfile({
        viewerType: "vadhu",
        viewerStatus: "active",
        targetType: "vadhu",
        targetStatus: "active",
        isOwner: false,
        isStaff: false,
      }),
    ).toBe(false);
  });

  it("lets draft, review and paused members search, but not banned ones", () => {
    expect(canSearchFamilies("draft")).toBe(true);
    expect(canSearchFamilies("pending_review")).toBe(true);
    expect(canSearchFamilies("active")).toBe(true);
    expect(canSearchFamilies("hidden")).toBe(true);
    expect(canSearchFamilies("on_hold")).toBe(false);
    expect(canSearchFamilies("banned")).toBe(false);
    expect(canSearchFamilies("married")).toBe(false);
  });

  it("lets on_hold browse Discover and open cards without unlocking chat", () => {
    expect(canBrowseDiscover("on_hold")).toBe(true);
    expect(canBrowseDiscover("banned")).toBe(false);
    expect(
      canViewProfile({
        viewerType: "vadhu",
        viewerStatus: "on_hold",
        targetType: "vara",
        targetStatus: "active",
        isOwner: false,
        isStaff: false,
      }),
    ).toBe(true);
    expect(canSearchFamilies("on_hold")).toBe(false);
  });

  it("blocks hidden and deleted profiles", () => {
    expect(isPublicProfileStatus("hidden")).toBe(false);
    expect(isPublicProfileStatus("banned")).toBe(false);
    expect(
      canViewProfile({
        viewerType: "vara",
        viewerStatus: "active",
        targetType: "vadhu",
        targetStatus: "hidden",
        isOwner: false,
        isStaff: false,
      }),
    ).toBe(false);
    expect(
      canViewProfile({
        viewerType: "vara",
        viewerStatus: "active",
        targetType: "vadhu",
        targetStatus: "hidden",
        isOwner: false,
        isStaff: true,
      }),
    ).toBe(true);
  });

  it("lists complete profiles in review, but not as fully live", () => {
    expect(isListedProfileStatus("pending_review")).toBe(true);
    expect(isListedProfileStatus("active")).toBe(true);
    expect(isListedProfileStatus("draft")).toBe(false);
    expect(isPublicProfileStatus("pending_review")).toBe(false);
  });

  it("lets members open a profile awaiting review with restricted details", () => {
    expect(
      canViewProfile({
        viewerType: null,
        targetType: "vadhu",
        targetStatus: "pending_review",
        isOwner: false,
        isStaff: true,
      }),
    ).toBe(true);
    expect(
      canViewProfile({
        viewerType: "vara",
        viewerStatus: "active",
        targetType: "vadhu",
        targetStatus: "pending_review",
        isOwner: false,
        isStaff: false,
      }),
    ).toBe(true);
  });

  it("lets a draft member open an active opposite profile", () => {
    expect(
      canViewProfile({
        viewerType: "vara",
        viewerStatus: "draft",
        targetType: "vadhu",
        targetStatus: "active",
        isOwner: false,
        isStaff: false,
      }),
    ).toBe(true);
    expect(
      canViewProfile({
        viewerType: "vara",
        viewerStatus: "pending_review",
        targetType: "vadhu",
        targetStatus: "active",
        isOwner: false,
        isStaff: false,
      }),
    ).toBe(true);
  });

  it("lets a paused member still open Search profiles", () => {
    expect(
      canViewProfile({
        viewerType: "vara",
        viewerStatus: "hidden",
        targetType: "vadhu",
        targetStatus: "active",
        isOwner: false,
        isStaff: false,
      }),
    ).toBe(true);
  });

  it("explains pause separately from deleted or married", () => {
    expect(profileUnavailableReason("hidden")).toBe("paused");
    expect(profileUnavailableReason("married")).toBe("married");
    expect(profileUnavailableReason("banned")).toBe("gone");
    expect(profileUnavailableCopy("paused")).toEqual({
      title: "Profile paused",
      body: "This member has paused their profile for now. It is not deleted — they may come back later.",
    });
    expect(profileUnavailableCopy("married").title).toBe("Profile closed");
    expect(profileUnavailableCopy("gone").title).toBe("Profile not available");
    expect(profileUnavailableCopy("gone").body).not.toMatch(/paused/i);
  });

  it("lets sent or received interest open a paused profile they already know", () => {
    expect(
      canViewProfile({
        viewerType: null,
        viewerStatus: "hidden",
        targetType: "vadhu",
        targetStatus: "active",
        isOwner: false,
        isStaff: false,
        linkedByInterest: true,
      }),
    ).toBe(true);
    expect(
      canViewProfile({
        viewerType: "vara",
        viewerStatus: "active",
        targetType: "vadhu",
        targetStatus: "hidden",
        isOwner: false,
        isStaff: false,
        linkedByInterest: true,
      }),
    ).toBe(true);
  });

  it("lets the owner open their own hidden profile", () => {
    expect(
      canViewProfile({
        viewerType: "vadhu",
        viewerStatus: "hidden",
        targetType: "vadhu",
        targetStatus: "hidden",
        isOwner: true,
        isStaff: false,
      }),
    ).toBe(true);
  });

  it("hides admin-owned profiles from staff and members", () => {
    expect(
      canViewProfile({
        viewerType: "vadhu",
        viewerStatus: "active",
        targetType: "vara",
        targetStatus: "active",
        isOwner: false,
        isStaff: true,
        targetOwnerIsAdmin: true,
        viewerIsAdmin: false,
      }),
    ).toBe(false);
    expect(
      canViewProfile({
        viewerType: "vadhu",
        viewerStatus: "active",
        targetType: "vara",
        targetStatus: "active",
        isOwner: false,
        isStaff: false,
        targetOwnerIsAdmin: true,
        viewerIsAdmin: true,
      }),
    ).toBe(true);
  });

  it("allows staff to view active same-type profiles", () => {
    expect(
      canViewProfile({
        viewerType: "vadhu",
        viewerStatus: "active",
        targetType: "vadhu",
        targetStatus: "active",
        isOwner: false,
        isStaff: true,
      }),
    ).toBe(true);
  });
});
