import { describe, expect, it } from "vitest";
import { hasAcceptedInterest } from "./interest-status";
import { detailsVisible, discoverPhotosVisible, inboxPhotoVisible, photosVisible } from "./photo-privacy";

describe("photo privacy", () => {
  it("hides photos until interest is accepted by default", () => {
    expect(photosVisible({})).toBe(false);
    expect(photosVisible({ hideUntilAccept: true })).toBe(false);
    expect(photosVisible({ accepted: true })).toBe(true);
    expect(photosVisible({ own: true })).toBe(true);
    expect(photosVisible({ staff: true })).toBe(true);
    expect(photosVisible({ hideUntilAccept: false })).toBe(true);
    expect(photosVisible({ hideUntilAccept: true, interestReceived: true })).toBe(false);
  });

  it("keeps locked details hidden until accept, even if interest is only pending", () => {
    expect(detailsVisible({ hideUntilAccept: true })).toBe(false);
    expect(detailsVisible({ hideUntilAccept: true, accepted: true })).toBe(true);
    expect(detailsVisible({ own: true, hideUntilAccept: true })).toBe(true);
    expect(detailsVisible({ hideUntilAccept: false })).toBe(true);
  });

  it("requires a known flag and acceptance for the working pair in Discover", () => {
    const ties = [
      { from_profile_id: "target", to_profile_id: "working", status: "pending" },
      { from_profile_id: "target", to_profile_id: "different", status: "accepted" },
    ];
    expect(discoverPhotosVisible({
      hideUntilAccept: true, accepted: hasAcceptedInterest(ties, "working", "target"),
    })).toBe(false);
    expect(discoverPhotosVisible({
      hideUntilAccept: undefined, accepted: hasAcceptedInterest(ties, "different", "target"),
    })).toBe(false);
    expect(discoverPhotosVisible({
      hideUntilAccept: true, accepted: hasAcceptedInterest(ties, "different", "target"),
    })).toBe(true);
    expect(discoverPhotosVisible({ own: true, hideUntilAccept: undefined, accepted: false })).toBe(true);
  });

  it("uses the same avatar protection for Inbox previews and open chats", () => {
    const active = { status: "active", hideUntilAccept: true, accepted: false };
    expect(inboxPhotoVisible(active)).toBe(false);
    expect(inboxPhotoVisible({ ...active, accepted: true })).toBe(true);
    expect(inboxPhotoVisible({ ...active, hideUntilAccept: false })).toBe(true);
    expect(inboxPhotoVisible({ ...active, hideUntilAccept: null, accepted: true })).toBe(false);
    expect(inboxPhotoVisible({ ...active, status: "pending_review", hideUntilAccept: false })).toBe(false);
    expect(inboxPhotoVisible({ ...active, accepted: true, blocked: true })).toBe(false);
    expect(inboxPhotoVisible({ ...active, status: "draft", own: true })).toBe(true);
  });
});
