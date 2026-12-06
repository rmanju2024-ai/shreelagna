import { describe, expect, it } from "vitest";
import {
  verificationAwaitingDecision,
  verificationNeedsUpload,
  verificationStep,
} from "./member-steps";

describe("verificationStep", () => {
  it("keeps appealed and requested on Upload until a document arrives", () => {
    expect(verificationStep("requested", 0)).toBe(1);
    expect(verificationStep("requested", null)).toBe(1);
    expect(verificationStep("appealed", 0)).toBe(1);
    expect(verificationStep("appealed", null)).toBe(1);
    expect(verificationStep("requested", 1)).toBe(2);
    expect(verificationStep("appealed", 2)).toBe(2);
  });

  it("marks Review while desk is working, Decision after a verdict", () => {
    expect(verificationStep("in_review", 1)).toBe(2);
    expect(verificationStep("approved", 1)).toBe(3);
    expect(verificationStep("rejected", 0)).toBe(3);
    expect(verificationStep("withdrawn", 1)).toBeNull();
  });
});

describe("verification upload / waiting gates", () => {
  it("opens the picker when a first document is still missing", () => {
    expect(verificationNeedsUpload("requested", 0)).toBe(true);
    expect(verificationNeedsUpload("requested", 1)).toBe(true);
    expect(verificationNeedsUpload("appealed", 0)).toBe(true);
    expect(verificationNeedsUpload("appealed", 1)).toBe(false);
    expect(verificationNeedsUpload("in_review", 1)).toBe(false);
    expect(verificationNeedsUpload("in_review", 0)).toBe(true);
  });

  it("shows the waiting copy once a document is with the desk", () => {
    expect(verificationAwaitingDecision("in_review", 1)).toBe(true);
    expect(verificationAwaitingDecision("in_review", 0)).toBe(false);
    expect(verificationAwaitingDecision("appealed", 1)).toBe(true);
    expect(verificationAwaitingDecision("appealed", 0)).toBe(false);
    expect(verificationAwaitingDecision("requested", 1)).toBe(true);
    expect(verificationAwaitingDecision("requested", 0)).toBe(false);
  });
});
