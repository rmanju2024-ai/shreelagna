export function otherProfileLocked(args: {
  own: boolean;
  needComplete?: boolean;
  needPlan?: boolean;
  /** @deprecated Target in-review no longer locks the whole profile for peers. */
  targetAwaitingReview?: boolean;
}): boolean {
  // Under-review peers stay openable; only the viewer's own readiness (complete + plan) locks.
  return !args.own && Boolean(args.needComplete || args.needPlan);
}
