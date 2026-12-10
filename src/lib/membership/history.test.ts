import { describe, expect, it } from "vitest";
import { membershipHistoryCopy } from "./history";

const base = {
  id: "1",
  plan_code: "gold",
  source: "request",
  status: "pending",
  created_at: "2026-03-01T00:00:00Z",
  starts_at: null as string | null,
  ends_at: null as string | null,
  note: null as string | null,
};

describe("membershipHistoryCopy", () => {
  it("labels waiting, live, rejected, and refunded rows for members", () => {
    expect(membershipHistoryCopy(base).outcome).toBe("Waiting");
    expect(membershipHistoryCopy({
      ...base,
      status: "active",
      starts_at: "2026-01-01T00:00:00Z",
      ends_at: "2030-01-01T00:00:00Z",
    }).outcome).toBe("Live");
    expect(membershipHistoryCopy({
      ...base,
      status: "cancelled",
      starts_at: null,
    }).outcome).toBe("Not approved");
    expect(membershipHistoryCopy({
      ...base,
      status: "cancelled",
      starts_at: "2026-01-01T00:00:00Z",
      ends_at: "2026-06-01T00:00:00Z",
      note: "Refunded: UPI reverse",
    })).toMatchObject({
      outcome: "Cancelled",
      detail: "Cover closed after a refund note.",
    });
  });
});
