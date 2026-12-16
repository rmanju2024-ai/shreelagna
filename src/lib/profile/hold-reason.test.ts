import { describe, expect, it } from "vitest";
import { profileHoldReason } from "./hold-reason";

describe("profileHoldReason", () => {
  it("prefers complete-profile over accept-interest when both could apply", () => {
    expect(
      profileHoldReason({
        needComplete: true,
        thread: "accepted",
      }),
    ).toMatch(/Finish your profile/i);
    expect(
      profileHoldReason({
        needComplete: true,
        thread: "received",
      }),
    ).not.toMatch(/accept their interest/i);
  });

  it("uses plan copy when the licence is the block", () => {
    expect(profileHoldReason({ planLapsed: true, thread: "received" })).toMatch(/Renew your plan/i);
    expect(profileHoldReason({ needPlan: true })).toMatch(/Get a plan/i);
  });

  it("uses interest copy only when that is the real gate", () => {
    expect(profileHoldReason({ thread: "received" })).toMatch(/accept their interest/i);
    expect(profileHoldReason({ thread: "sent" })).toMatch(/they accept your interest/i);
  });
});
