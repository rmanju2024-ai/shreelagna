import { describe, expect, it } from "vitest";
import { shouldNotifyShortlistOwner } from "./shortlist-notify";

describe("shouldNotifyShortlistOwner", () => {
  it("notifies the shortlisted member's own profile for any house status", () => {
    for (const status of ["active", "pending_review", "draft", "on_hold", "hidden"]) {
      expect(
        shouldNotifyShortlistOwner({ ownerUserId: "owner", targetStatus: status, blocked: false }),
      ).toBe(true);
    }
  });

  it("skips bans, deletes, blocks, and missing owners", () => {
    expect(
      shouldNotifyShortlistOwner({ ownerUserId: "owner", targetStatus: "banned", blocked: false }),
    ).toBe(false);
    expect(
      shouldNotifyShortlistOwner({ ownerUserId: "owner", targetStatus: "deleted", blocked: false }),
    ).toBe(false);
    expect(
      shouldNotifyShortlistOwner({ ownerUserId: "owner", targetStatus: "active", blocked: true }),
    ).toBe(false);
    expect(
      shouldNotifyShortlistOwner({ ownerUserId: null, targetStatus: "active", blocked: false }),
    ).toBe(false);
  });
});
