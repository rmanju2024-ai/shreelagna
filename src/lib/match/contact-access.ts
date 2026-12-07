/**
 * Contact reveal and chat write rules shared by profile UI and server actions.
 * Keep these in sync with browse-profile-view + postChatMessage gates.
 */

/** First-time contact reveal needs a live plan unless the pair already accepted. */
export function contactRevealPlanError(args: {
  live: boolean;
  accepted: boolean;
  alreadyViewed: boolean;
}): "plan" | null {
  if (args.alreadyViewed) return null;
  if (!args.live && !args.accepted) return "plan";
  return null;
}

/** Chat write: live plan, or accepted interest keeps the thread open after licence ends. */
export function canWriteChat(args: { live: boolean; accepted: boolean }): boolean {
  return args.live || args.accepted;
}
