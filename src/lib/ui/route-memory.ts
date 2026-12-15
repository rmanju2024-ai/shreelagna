const KEY = "mc-last-route";
/** Android may discard a backgrounded WebView; a return within this window resumes the same place. */
export const ROUTE_MEMORY_TTL_MS = 6 * 60 * 60 * 1000;

const RESTORABLE = ["/app", "/browse", "/about"];
const SKIPPED = ["/app/profiles/new", "/app/logout"];
const ENTRY_PATHS = ["/", "/app"];

export type RememberedRoute = { path: string; y: number; at: number };

export function isRestorablePath(path: string): boolean {
  const pathname = path.split("?")[0] ?? path;
  if (SKIPPED.some((skip) => pathname.startsWith(skip))) return false;
  return RESTORABLE.some((root) => pathname === root || pathname.startsWith(`${root}/`));
}

export function isEntryPath(pathname: string): boolean {
  return ENTRY_PATHS.includes(pathname);
}

export function parseRememberedRoute(raw: string | null, now = Date.now()): RememberedRoute | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<RememberedRoute>;
    if (typeof value.path !== "string" || !value.path.startsWith("/") || value.path.startsWith("//")) return null;
    if (!isRestorablePath(value.path)) return null;
    const at = Number(value.at);
    if (!Number.isFinite(at) || now - at > ROUTE_MEMORY_TTL_MS || at > now + 60_000) return null;
    const y = Number(value.y);
    return { path: value.path, y: Number.isFinite(y) && y > 0 ? Math.round(y) : 0, at };
  } catch {
    return null;
  }
}

export function rememberRoute(path: string, y: number) {
  if (!isRestorablePath(path)) return;
  try {
    localStorage.setItem(KEY, JSON.stringify({ path, y: Math.max(0, Math.round(y)), at: Date.now() }));
  } catch {
    /* private mode */
  }
}

export function readRememberedRoute(): RememberedRoute | null {
  try {
    return parseRememberedRoute(localStorage.getItem(KEY));
  } catch {
    return null;
  }
}

export function forgetRoute() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* private mode */
  }
}
