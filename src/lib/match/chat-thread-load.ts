/** Classify a Chat thread RSC load after unlock / soft refresh. */
export type ChatThreadLoadFate = "ok" | "retry" | "gone";

/**
 * Transient query failures must never become a soft 404 — unlock after idle
 * often refreshes the thread before cookies/RLS are ready again.
 * Known-missing access returns the member to the Inbox list instead.
 */
export function chatThreadLoadFate(input: {
  threadError?: { message?: string } | null;
  thread: { id: string } | null | undefined;
  mineOk: boolean;
  interestError?: { message?: string } | null;
  canChat: boolean;
  otherError?: { message?: string } | null;
  otherOpen: boolean;
}): ChatThreadLoadFate {
  if (input.threadError || input.interestError || input.otherError) return "retry";
  if (!input.thread || !input.mineOk || !input.canChat || !input.otherOpen) return "gone";
  return "ok";
}
