import { describe, expect, it } from "vitest";
import { shouldNotifyShortlistOwner } from "./shortlist-notify";

describe("shouldNotifyShortlistOwner", () => {
  it("notifies live and under-review profiles", () => {
    expect(
      shouldNotifyShortlistOwner({ ownerUserId: "owner", targetStatus: "active", blocked: false }),
    ).toBe(true);
    expect(
      shouldNotifyShortlistOwner({
        ownerUserId: "owner",
        targetStatus: "pending_review",
        blocked: false,
      }),
    ).toBe(true);
  });

  it("skips drafts, bans, blocks, and missing owners", () => {
    expect(
      shouldNotifyShortlistOwner({ ownerUserId: "owner", targetStatus: "draft", blocked: false }),
    ).toBe(false);
    expect(
      shouldNotifyShortlistOwner({ ownerUserId: "owner", targetStatus: "banned", blocked: false }),
    ).toBe(false);
    expect(
      shouldNotifyShortlistOwner({ ownerUserId: "owner", targetStatus: "active", blocked: true }),
    ).toBe(false);
    expect(
      shouldNotifyShortlistOwner({ ownerUserId: null, targetStatus: "active", blocked: false }),
    ).toBe(false);
  });
});
