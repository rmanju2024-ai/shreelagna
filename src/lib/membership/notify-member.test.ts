import { describe, expect, it } from "vitest";
import { membershipNoticeCopy } from "./notify-member";

describe("membershipNoticeCopy", () => {
  it("covers approve, reject, extend, refund, and grant without staff invoice text", () => {
    expect(membershipNoticeCopy({
      operation: "confirm",
      planCode: "gold",
      planName: "Gold",
      endsAt: "2030-07-26T14:00:00Z",
    })).toEqual({
      kind: "plan_approved",
      title: "Plan approved",
      body: "Gold is active until 26 Jul 2030.",
    });
    expect(membershipNoticeCopy({
      operation: "decline",
      planCode: "gold",
      planName: "Gold",
    })?.kind).toBe("plan_rejected");
    expect(membershipNoticeCopy({
      operation: "extend",
      planCode: "gold",
      planName: "Gold",
      endsAt: "2031-01-01T00:00:00Z",
    })?.body).toContain("until");
    expect(membershipNoticeCopy({
      operation: "refund",
      planCode: "gold",
      planName: "Gold",
    })?.body).not.toMatch(/UPI|invoice/i);
    expect(membershipNoticeCopy({
      operation: "grant",
      planCode: "plus5",
      planName: "Five more",
    })?.kind).toBe("plan_addon");
  });
});
