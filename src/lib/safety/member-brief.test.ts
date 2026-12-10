import { describe, expect, it } from "vitest";
import {
  MEMBER_SAFETY_BRIEF,
  MEMBER_SAFETY_BRIEF_COOLDOWN_MS,
  MEMBER_SAFETY_BRIEF_KEY,
  MEMBER_SAFETY_BRIEF_MAX_GAP_MS,
  MEMBER_SAFETY_BRIEF_SESSION_KEY,
  markSafetyBriefDismissed,
  markSafetyBriefShown,
  readSafetyBriefMemory,
  safetyBriefSessionStamp,
  safetyBriefShownThisSession,
  shouldShowSafetyBrief,
} from "./member-brief";

const HOUR = 60 * 60 * 1000;

describe("member safety brief", () => {
  it("keeps a short dismissible key and practical do/don’t lines", () => {
    expect(MEMBER_SAFETY_BRIEF_KEY).toBe("mc-safety-brief-v2");
    expect(MEMBER_SAFETY_BRIEF.dos).toHaveLength(3);
    expect(MEMBER_SAFETY_BRIEF.donts).toHaveLength(3);
    expect(MEMBER_SAFETY_BRIEF.moreHref).toBe("/app/safety");
    expect(MEMBER_SAFETY_BRIEF.donts.join(" ")).toMatch(/mobile|email|WhatsApp/i);
    expect(MEMBER_SAFETY_BRIEF.donts.join(" ")).toMatch(/profile|investigate|trust/i);
    expect(MEMBER_SAFETY_BRIEF.dos.join(" ")).toMatch(/family|MarriageConnect|Block|report/i);
  });

  it("shows first time, hides after dismiss, then returns after 24h", () => {
    const now = Date.parse("2026-12-09T12:00:00+05:30");
    expect(shouldShowSafetyBrief({}, now)).toBe(true);

    const dismissed = markSafetyBriefDismissed({}, now, "2026-12-09T06:00:00Z");
    expect(shouldShowSafetyBrief(dismissed, now + HOUR, { lastSignInAt: "2026-12-09T06:00:00Z" })).toBe(false);
    expect(
      shouldShowSafetyBrief(dismissed, now + MEMBER_SAFETY_BRIEF_COOLDOWN_MS, {
        lastSignInAt: "2026-12-09T06:00:00Z",
      }),
    ).toBe(true);
  });

  it("does not force a re-show on a new login inside the 24h cooldown", () => {
    const now = Date.parse("2026-12-09T12:00:00+05:30");
    const dismissed = markSafetyBriefDismissed({}, now, "2026-12-09T06:00:00Z");
    expect(
      shouldShowSafetyBrief(dismissed, now + 2 * HOUR, { lastSignInAt: "2026-12-09T08:00:00Z" }),
    ).toBe(false);
  });

  it("forces a reminder within 48h for members who stay signed in", () => {
    const now = Date.parse("2026-12-09T12:00:00+05:30");
    const shown = markSafetyBriefShown({}, now, "2026-12-09T06:00:00Z");
    expect(
      shouldShowSafetyBrief(shown, now + MEMBER_SAFETY_BRIEF_MAX_GAP_MS, {
        lastSignInAt: "2026-12-09T06:00:00Z",
      }),
    ).toBe(true);
  });


  it("migrates legacy forever-dismiss into a cooldown starting now", () => {
    const now = 1_000_000;
    const memory = readSafetyBriefMemory("1", now);
    expect(memory.dismissedAt).toBe(now);
    expect(shouldShowSafetyBrief(memory, now + HOUR)).toBe(false);
    expect(shouldShowSafetyBrief(memory, now + MEMBER_SAFETY_BRIEF_COOLDOWN_MS)).toBe(true);
  });

  it("treats the brief as once per tab sign-in, not per profile remount", () => {
    expect(MEMBER_SAFETY_BRIEF_SESSION_KEY).toBe("mc-safety-brief-session-v1");
    expect(safetyBriefSessionStamp("2026-12-09T06:00:00Z")).toBe("2026-12-09T06:00:00Z");
    expect(safetyBriefShownThisSession("2026-12-09T06:00:00Z", "2026-12-09T06:00:00Z")).toBe(true);
    expect(safetyBriefShownThisSession("2026-12-09T06:00:00Z", "2026-12-09T10:00:00Z")).toBe(false);
    expect(safetyBriefShownThisSession(null, "2026-12-09T06:00:00Z")).toBe(false);
  });
});
