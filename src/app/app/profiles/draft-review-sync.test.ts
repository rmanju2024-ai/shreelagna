import { describe, expect, it } from "vitest";
import { nextReviewStatus } from "@/lib/profile/completeness";

describe("draft → staff review", () => {
  it("moves a complete draft into pending_review", () => {
    expect(nextReviewStatus("draft", true)).toBe("pending_review");
  });

  it("keeps an incomplete draft as draft", () => {
    expect(nextReviewStatus("draft", false)).toBe("draft");
  });

  it("keeps an already-reviewed complete profile in pending_review", () => {
    expect(nextReviewStatus("pending_review", true)).toBe("pending_review");
  });
});
