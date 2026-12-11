import { describe, expect, it } from "vitest";
import {
  canBrowseDiscover,
  canSearchFamilies,
  isMarriageFixed,
  isStaffClosed,
  listingLockAccessCopy,
  listingLockKind,
  matchingToolsLocked,
  marriageFixedAccessCopy,
  canViewProfile,
  isListedProfileStatus,
  isPublicProfileStatus,
  listedPeerOpenFallback,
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

  it("lets draft and paused members search; review browses but cannot start new chat", () => {
    expect(canSearchFamilies("draft")).toBe(true);
    expect(canSearchFamilies("pending_review")).toBe(false);
    expect(canSearchFamilies("active")).toBe(true);
    expect(canSearchFamilies("hidden")).toBe(true);
    expect(canSearchFamilies("on_hold")).toBe(false);
    expect(canSearchFamilies("banned")).toBe(false);
    expect(canSearchFamilies("married")).toBe(false);
  });

  it("lets on_hold and in-review browse Discover and open cards without unlocking chat", () => {
    expect(canBrowseDiscover("on_hold")).toBe(true);
    expect(canBrowseDiscover("pending_review")).toBe(true);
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

  it("opens listed in-review peers via service fallback instead of Profile not available", () => {
    expect(listedPeerOpenFallback("pending_review")).toBe("service-open");
    expect(listedPeerOpenFallback("active")).toBe("service-open");
    expect(listedPeerOpenFallback("hidden")).toBe("unavailable");
    expect(listedPeerOpenFallback("married")).toBe("unavailable");
    expect(listedPeerOpenFallback(null)).toBe("gone");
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

  it("explains draft, review, hold, pause, closed, and marriage without a vague not-available line", () => {
    expect(profileUnavailableReason("draft")).toBe("draft");
    expect(profileUnavailableReason("pending_review")).toBe("review");
    expect(profileUnavailableReason("on_hold")).toBe("on_hold");
    expect(profileUnavailableReason("hidden")).toBe("paused");
    expect(profileUnavailableReason("married")).toBe("married");
    expect(profileUnavailableReason("banned")).toBe("closed");
    expect(profileUnavailableCopy("draft")).toEqual({
      title: "Profile is still a draft",
      body: "This member is still finishing their profile. It is not open on Search yet.",
    });
    expect(profileUnavailableCopy("review")).toEqual({
      title: "Under review",
      body: "Opens when live.",
    });
    expect(profileUnavailableCopy("on_hold").title).toBe("Profile is on hold");
    expect(profileUnavailableCopy("paused")).toEqual({
      title: "Profile paused",
      body: "This member has paused their profile for now. They may return later.",
    });
    expect(profileUnavailableCopy("married").title).toBe("Marriage fixed");
    expect(profileUnavailableCopy("married").body).toMatch(/no longer open on Search/i);
    expect(profileUnavailableCopy("closed").title).toBe("Profile closed");
    expect(profileUnavailableCopy("gone").title).toBe("Profile not available");
    expect(profileUnavailableCopy("gone").body).toMatch(/no longer on MarriageConnect/i);
  });

  it("keeps marriage-fixed account access copy clear for Home, Discover, and Inbox", () => {
    expect(isMarriageFixed("married")).toBe(true);
    expect(isMarriageFixed("active")).toBe(false);
    expect(isMarriageFixed("hidden")).toBe(false);
    const copy = marriageFixedAccessCopy();
    expect(copy.title).toBe("Marriage fixed");
    expect(copy.home).toMatch(/Matching is closed/i);
    expect(copy.discover).toBe("Discover is closed for this profile.");
    expect(copy.inbox).toMatch(/Earlier chats stay readable/i);
    expect(copy.interests).toBe("Interests are closed for this profile.");
    expect(copy.shortlist).toBe("Shortlist is closed for this profile.");
    expect(copy.safety).toMatch(/Help & support/i);
    expect(copy.verification).toBe("Verification is closed for this profile.");
    expect(copy.blocked).toBe("Blocked list is closed for this profile.");
    expect(copy.profile).toBe("Other profiles are closed for this profile.");
    expect(copy.profileEdit).toBe("This profile is view only.");
    expect(copy.settings).toBe("Privacy settings are view only.");
    expect(copy.chatClosed).toMatch(/Sending is closed/i);
    expect(copy.chatWelcome).toMatch(/New chat is closed/i);
  });

  it("locks Closed (banned) profiles like Marriage fixed, with house copy", () => {
    expect(isStaffClosed("banned")).toBe(true);
    expect(matchingToolsLocked("banned")).toBe(true);
    expect(matchingToolsLocked("married")).toBe(true);
    expect(matchingToolsLocked("hidden")).toBe(false);
    expect(listingLockKind("banned")).toBe("closed");
    const copy = listingLockAccessCopy("closed");
    expect(copy.title).toBe("Closed");
    expect(copy.home).toMatch(/Staff closed this profile/i);
    expect(copy.discover).toBe("Discover is closed for this profile.");
    expect(copy.settings).toBe("Privacy settings are view only.");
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

  it("blocks marriage-fixed and Closed viewers from other profiles even with an interest link", () => {
    expect(
      canViewProfile({
        viewerType: "vara",
        viewerStatus: "married",
        targetType: "vadhu",
        targetStatus: "active",
        isOwner: false,
        isStaff: false,
        linkedByInterest: true,
      }),
    ).toBe(false);
    expect(
      canViewProfile({
        viewerType: "vara",
        viewerStatus: "banned",
        targetType: "vadhu",
        targetStatus: "active",
        isOwner: false,
        isStaff: false,
        linkedByInterest: true,
      }),
    ).toBe(false);
    expect(
      canViewProfile({
        viewerType: "vara",
        viewerStatus: "married",
        targetType: "vadhu",
        targetStatus: "active",
        isOwner: true,
        isStaff: false,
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
