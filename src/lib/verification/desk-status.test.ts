import { describe, expect, it, vi } from "vitest";
import {
  applyDeskVerifyFilter,
  deskVerifyCountCopy,
  deskVerifyStatusLabel,
  isDeskVerifyDecision,
  parseDeskVerifyFilter,
} from "./desk-status";

describe("desk verification statuses", () => {
  it("defaults the queue to open work and maps legacy bookmarks", () => {
    expect(parseDeskVerifyFilter(undefined)).toBe("open");
    expect(parseDeskVerifyFilter("requested")).toBe("open");
    expect(parseDeskVerifyFilter("bogus")).toBe("open");
    expect(parseDeskVerifyFilter("approved")).toBe("approved");
    expect(parseDeskVerifyFilter("all")).toBe("all");
  });

  it("limits staff decisions to review outcomes", () => {
    expect(isDeskVerifyDecision("approved")).toBe(true);
    expect(isDeskVerifyDecision("rejected")).toBe(true);
    expect(isDeskVerifyDecision("in_review")).toBe(true);
    expect(isDeskVerifyDecision("expired")).toBe(true);
    expect(isDeskVerifyDecision("requested")).toBe(false);
    expect(isDeskVerifyDecision("appealed")).toBe(false);
    expect(isDeskVerifyDecision("withdrawn")).toBe(false);
  });

  it("filters open and closed queues", () => {
    const open = { eq: vi.fn(), in: vi.fn(function (this: unknown) { return this; }), or: vi.fn() };
    applyDeskVerifyFilter(open, "open");
    expect(open.in).toHaveBeenCalledWith("status", ["requested", "in_review", "appealed"]);

    const closed = { eq: vi.fn(), in: vi.fn(function (this: unknown) { return this; }), or: vi.fn() };
    applyDeskVerifyFilter(closed, "closed");
    expect(closed.in).toHaveBeenCalledWith("status", ["withdrawn", "expired"]);

    const approved = { eq: vi.fn(function (this: unknown) { return this; }), in: vi.fn(), or: vi.fn() };
    applyDeskVerifyFilter(approved, "approved");
    expect(approved.eq).toHaveBeenCalledWith("status", "approved");
  });

  it("keeps readable labels and counts", () => {
    expect(deskVerifyStatusLabel("in_review")).toBe("In review");
    expect(deskVerifyCountCopy("open", 1)).toBe("1 open case");
    expect(deskVerifyCountCopy("all", 2)).toBe("2 cases in every status");
  });
});
