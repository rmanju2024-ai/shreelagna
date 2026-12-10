import { describe, expect, it } from "vitest";
import { RESUME_SLEEP_MS, resumeNeedsSettle } from "./resume-refresh";

describe("resumeNeedsSettle", () => {
  it("treats a short flicker as not needing settle", () => {
    expect(resumeNeedsSettle(1_000, 1_500)).toBe(false);
  });

  it("treats a long lock as needing settle before refresh", () => {
    expect(resumeNeedsSettle(1_000, 1_000 + RESUME_SLEEP_MS)).toBe(true);
  });
});
