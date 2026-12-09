const SCROLL_KEY = "sl-discover-scroll";
const PATH_KEY = "sl-discover-path";

let holdTimers: number[] = [];

function currentPath() {
  if (typeof window === "undefined") return "/browse";
  return `${window.location.pathname}${window.location.search}`;
}

export function clearDiscoverScrollHold() {
  if (typeof window === "undefined") return;
  for (const id of holdTimers) window.clearTimeout(id);
  holdTimers = [];
}

/** Remember Discover window scroll so peek open/close cannot lose the list place. */
export function rememberDiscoverScroll(y = typeof window !== "undefined" ? window.scrollY : 0) {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(SCROLL_KEY, String(Math.max(0, Math.round(y))));
  } catch {
    /* private mode */
  }
}

/** Remember the Discover list URL under a soft profile peek. */
export function rememberDiscoverPath(path = currentPath()) {
  if (typeof window === "undefined") return;
  try {
    if (!path.startsWith("/browse")) return;
    // Never store a profile peek URL as the return target.
    if (/^\/browse\/(?!results\/?$|filter\/?$)[^/]+\/?$/.test(path.split("?")[0]!)) return;
    sessionStorage.setItem(PATH_KEY, path);
  } catch {
    /* private mode */
  }
}

export function rememberDiscoverPlace(
  y = typeof window !== "undefined" ? window.scrollY : 0,
  path = currentPath(),
) {
  rememberDiscoverScroll(y);
  rememberDiscoverPath(path);
}

/**
 * Capture scroll for a peek open.
 * Next soft-nav often jumps to 0 before React effects run — never clobber a
 * deeper remembered place with that post-nav zero.
 */
export function captureDiscoverScroll(y = typeof window !== "undefined" ? window.scrollY : 0) {
  const prev = readDiscoverScroll();
  if (y <= 0 && prev != null && prev > 0) return prev;
  rememberDiscoverScroll(y);
  return y;
}

export function readDiscoverScroll(): number | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(SCROLL_KEY);
    if (raw == null || raw === "") return null;
    const y = Number(raw);
    return Number.isFinite(y) && y >= 0 ? y : null;
  } catch {
    return null;
  }
}

export function readDiscoverPath(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(PATH_KEY);
    if (!raw || !raw.startsWith("/browse")) return null;
    return raw;
  } catch {
    return null;
  }
}

export function restoreDiscoverScroll(fallback?: number | null) {
  if (typeof window === "undefined") return;
  const y = fallback ?? readDiscoverScroll();
  if (y == null) return;
  window.scrollTo(0, y);
  document.documentElement.scrollTop = y;
  document.body.scrollTop = y;
}

/**
 * Restore once, then once more after paint — no interval loops.
 * (Intervals + router.replace were causing Discover to feel like it kept refreshing.)
 */
export function holdDiscoverScroll(y?: number | null) {
  if (typeof window === "undefined") return;
  const target = y ?? readDiscoverScroll();
  if (target == null) return;
  clearDiscoverScrollHold();
  restoreDiscoverScroll(target);
  holdTimers.push(
    window.setTimeout(() => restoreDiscoverScroll(target), 0),
    window.setTimeout(() => restoreDiscoverScroll(target), 120),
  );
}

type LockState = {
  y: number;
  prevOverflow: string;
  prevPosition: string;
  prevTop: string;
  prevLeft: string;
  prevRight: string;
  prevWidth: string;
};

let lockState: LockState | null = null;

/**
 * Freeze the page under a peek without jumping to the top.
 * `overflow: hidden` alone resets scroll on many mobile browsers.
 */
export function lockBodyScroll(y = typeof window !== "undefined" ? window.scrollY : 0) {
  if (typeof document === "undefined") return y;
  const saved = captureDiscoverScroll(y);
  if (lockState) return lockState.y;

  const body = document.body;
  lockState = {
    y: saved,
    prevOverflow: body.style.overflow,
    prevPosition: body.style.position,
    prevTop: body.style.top,
    prevLeft: body.style.left,
    prevRight: body.style.right,
    prevWidth: body.style.width,
  };
  body.style.position = "fixed";
  body.style.top = `-${saved}px`;
  body.style.left = "0";
  body.style.right = "0";
  body.style.width = "100%";
  body.style.overflow = "hidden";
  return saved;
}

export function unlockBodyScroll(restoreY?: number | null, opts?: { restore?: boolean }) {
  if (typeof document === "undefined") return;
  const body = document.body;
  const y = restoreY ?? lockState?.y ?? readDiscoverScroll() ?? 0;
  const shouldRestore = opts?.restore !== false;

  if (lockState) {
    body.style.overflow = lockState.prevOverflow;
    body.style.position = lockState.prevPosition;
    body.style.top = lockState.prevTop;
    body.style.left = lockState.prevLeft;
    body.style.right = lockState.prevRight;
    body.style.width = lockState.prevWidth;
    lockState = null;
  } else {
    body.style.removeProperty("overflow");
    body.style.removeProperty("position");
    body.style.removeProperty("top");
    body.style.removeProperty("left");
    body.style.removeProperty("right");
    body.style.removeProperty("width");
  }

  if (shouldRestore) {
    rememberDiscoverScroll(y);
    restoreDiscoverScroll(y);
  }
}

export function isBodyScrollLocked() {
  return lockState != null || document.body.style.position === "fixed";
}
