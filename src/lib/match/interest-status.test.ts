import { describe, expect, it } from "vitest";
import {
  effectiveInterestStatus,
  formatInboxWhen,
  INTEREST_EXPIRE_DAYS,
  interestExpireHint,
  interestExpiredOutcomeNote,
  interestHistoryReason,
  interestStatusLabel,
  interestThreadState,
  isHistoryStatus,
  isStalePending,
  openInterestBlocksSend,
  canSendInterest,
  hasAcceptedInterest,
  interestPairOrFilter,
  interestRowForPair,
  pairCanChat,
  trimDeclineReason,
} from "./interest-status";

describe("interest status", () => {
  const now = Date.parse("2026-04-01T00:00:00Z");

  it("expires pending notes after 50 days", () => {
    const old = new Date(now - (INTEREST_EXPIRE_DAYS + 1) * 86400000).toISOString();
    expect(isStalePending(old, now)).toBe(true);
    expect(effectiveInterestStatus("pending", old, now)).toBe("expired");
    expect(isHistoryStatus("expired")).toBe(false);
  });

  it("keeps recent pending and accepted notes", () => {
    const fresh = new Date(now - 10 * 86400000).toISOString();
    expect(effectiveInterestStatus("pending", fresh, now)).toBe("pending");
    expect(effectiveInterestStatus("accepted", fresh, now)).toBe("accepted");
    expect(isHistoryStatus("declined")).toBe(true);
    expect(isHistoryStatus("deleted")).toBe(true);
    expect(isHistoryStatus("pending")).toBe(false);
    expect(isHistoryStatus("expired")).toBe(false);
    expect(interestStatusLabel("expired")).toBe("Expired");
    expect(interestStatusLabel("deleted")).toBe("Deleted");
  });

  it("explains expired interest without moving it to History", () => {
    expect(interestHistoryReason("expired", { sentByMe: true })).toMatch(/send interest again/i);
    expect(interestHistoryReason("expired", { sentByMe: false })).toMatch(/send a request/i);
    expect(interestExpireHint(new Date(now - 10 * 86400000).toISOString(), now)).toMatch(/Expires in 40 days/i);
    expect(
      interestExpiredOutcomeNote({
        sentByMe: true,
        createdAt: "2026-01-01T10:00:00+05:30",
        expiredAt: "2026-02-20T10:00:00+05:30",
      }),
    ).toMatch(/You sent interest.*expired.*send the request again/i);
    expect(
      interestExpiredOutcomeNote({
        sentByMe: false,
        createdAt: "2026-01-01T10:00:00+05:30",
        expiredAt: "2026-02-20T10:00:00+05:30",
      }),
    ).toMatch(/Interest was received.*expired.*send a request/i);
    expect(interestHistoryReason("declined", { sentByMe: true })).toBe("They declined your interest.");
    expect(interestHistoryReason("declined", { sentByMe: true, declineReason: "Not a match" })).toBe("They declined: Not a match");
    expect(interestHistoryReason("declined", { sentByMe: false, declineReason: "Too far" })).toBe("You declined: Too far");
    expect(interestHistoryReason("declined", { sentByMe: false })).toBe("You declined this interest.");
    expect(interestHistoryReason("deleted", { sentByMe: true })).toBe("This interest was closed.");
    expect(interestHistoryReason("pending", { sentByMe: true })).toBeNull();
  });

  it("hides send once a thread exists", () => {
    expect(interestThreadState(null, false)).toBe("none");
    expect(interestThreadState("pending", true)).toBe("sent");
    expect(interestThreadState("pending", false)).toBe("received");
    expect(interestThreadState("accepted", true)).toBe("accepted");
    expect(interestThreadState("declined", false)).toBe("closed");
    expect(interestThreadState("expired", true)).toBe("closed");
  });

  it("blocks a reverse send while pending or accepted", () => {
    expect(openInterestBlocksSend("pending")).toBe(true);
    expect(openInterestBlocksSend("accepted")).toBe(true);
    expect(openInterestBlocksSend("declined")).toBe(false);
    expect(openInterestBlocksSend(null)).toBe(false);
    expect(trimDeclineReason("  too far  ")).toBe("too far");
    expect(trimDeclineReason("   ")).toBeNull();
    expect(trimDeclineReason("x".repeat(300))?.length).toBe(280);
  });

  it("rejects a forged self-interest or incomplete profile pair", () => {
    expect(canSendInterest("profile-a", "profile-a")).toBe(false);
    expect(canSendInterest("profile-a", "")).toBe(false);
    expect(canSendInterest(null, "profile-b")).toBe(false);
    expect(canSendInterest("profile-a", "profile-b")).toBe(true);
  });

  it("prints history date and time", () => {
    expect(formatInboxWhen("2026-04-01T10:05:00+05:30")).toBe("1 Apr 2026 · 10:05 am IST");
  });

  it("opens chat after interest is sent or accepted", () => {
    const pending = [{ from_profile_id: "a", to_profile_id: "b", status: "pending", created_at: new Date().toISOString() }];
    expect(pairCanChat(pending, "a", "b")).toBe(true);
    expect(hasAcceptedInterest(pending, "a", "b")).toBe(false);
    expect(pairCanChat([{ ...pending[0], status: "declined" }], "a", "b")).toBe(false);
  });

  it("does not treat a sibling house profile's accepted request as this profile's", () => {
    const rows = [
      { from_profile_id: "older-sibling", to_profile_id: "jagadeep", status: "accepted", created_at: new Date().toISOString() },
    ];
    expect(hasAcceptedInterest(rows, "smart", "jagadeep")).toBe(false);
    expect(hasAcceptedInterest(rows, "older-sibling", "jagadeep")).toBe(true);
    expect(interestRowForPair(rows, "smart", "jagadeep")).toBeUndefined();
    expect(interestRowForPair(rows, "older-sibling", "jagadeep")?.from_profile_id).toBe("older-sibling");
    expect(interestPairOrFilter("smart", "jagadeep")).toBe(
      "and(from_profile_id.eq.smart,to_profile_id.eq.jagadeep),and(from_profile_id.eq.jagadeep,to_profile_id.eq.smart)",
    );
  });
});
