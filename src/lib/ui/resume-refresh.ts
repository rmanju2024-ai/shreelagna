/** Phone lock / tab hide long enough that session cookies may need a beat. */
export const RESUME_SLEEP_MS = 5_000;
/** Delay before soft RSC refresh after a long hide. */
export const RESUME_REFRESH_DELAY_MS = 400;

/** True when the tab was hidden long enough to treat unlock as a cold resume. */
export function resumeNeedsSettle(hiddenAt: number, now = Date.now()) {
  return hiddenAt > 0 && now - hiddenAt >= RESUME_SLEEP_MS;
}
