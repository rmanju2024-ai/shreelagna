/** Phone lock / tab hide long enough that session cookies may need a beat. */
export const RESUME_SLEEP_MS = 5_000;
/** Delay before soft RSC refresh after a long hide. */
export const RESUME_REFRESH_DELAY_MS = 400;

/** True when the tab was hidden long enough to treat unlock as a cold resume. */
export function resumeNeedsSettle(hiddenAt: number, now = Date.now()) {
  return hiddenAt > 0 && now - hiddenAt >= RESUME_SLEEP_MS;
}

const RESUME_REFRESH_GAP_MS = 4_000;
let lastResumeRefreshAt = 0;

/**
 * Several live components wake on the same unlock. Only the first one refreshes the
 * page; the rest skip so a resume costs one request instead of a burst.
 */
export function claimResumeRefresh(now = Date.now()) {
  if (now - lastResumeRefreshAt < RESUME_REFRESH_GAP_MS) return false;
  lastResumeRefreshAt = now;
  return true;
}
