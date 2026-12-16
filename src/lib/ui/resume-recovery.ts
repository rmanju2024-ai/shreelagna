const KEY = "mc-resume-recovery";
const LOOP_GUARD_MS = 15_000;

const FAULT = /ChunkLoadError|Loading (CSS )?chunk|Failed to fetch|Load failed|NetworkError|Importing a module script failed|Failed to find Server Action|Connection closed|fetch failed/i;

/** Errors a backgrounded app throws when its network or old bundle went stale — not real bugs. */
export function isResumeFault(error: { name?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return FAULT.test(`${error.name ?? ""} ${error.message ?? ""}`);
}

/** Reloads the current URL once (loop-guarded) so the app comes back where it was instead of showing an error. */
export function recoverFromResumeFault(error: { name?: string; message?: string } | null | undefined): boolean {
  if (typeof window === "undefined" || !isResumeFault(error)) return false;
  try {
    const last = Number(sessionStorage.getItem(KEY) ?? 0);
    if (Date.now() - last < LOOP_GUARD_MS) return false;
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    return false;
  }
  window.location.reload();
  return true;
}

/** Retry for an error screen: a full reload, because reset() alone re-renders the same failed result. Also reloads by itself once the connection returns. */
export function retryAfterError(): () => void {
  if (typeof window === "undefined") return () => {};
  const reload = () => window.location.reload();
  window.addEventListener("online", reload, { once: true });
  return () => window.removeEventListener("online", reload);
}
