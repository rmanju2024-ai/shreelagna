/**
 * One reason for withheld profile fields (details, prefs, media).
 * Callers must pick the real gate — never show “accept interest” when the block is plan/complete.
 */
export function profileHoldReason(input: {
  needComplete?: boolean;
  needPlan?: boolean;
  planLapsed?: boolean;
  targetAwaitingReview?: boolean;
  /** Interest thread with this profile, when known. */
  thread?: "none" | "sent" | "received" | "accepted" | string | null;
}): string {
  if (input.needComplete) return "Finish your must-have profile details to see this.";
  if (input.planLapsed) return "Renew the licence to see this.";
  if (input.needPlan) return "A live plan unlocks this.";
  // Target under review stays openable; pending photo/video are filtered separately.
  if (input.thread === "sent") return "Shown when they accept your interest.";
  if (input.thread === "received") return "Shown once you accept this interest.";
  if (input.thread === "accepted") return "Finish your must-have profile details to see this.";
  return "Shown after interest is accepted.";
}
