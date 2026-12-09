const SCROLL_KEY = "sl-discover-scroll";

/** Remember Discover window scroll so peek open/close cannot lose the list place. */
export function rememberDiscoverScroll(y = typeof window !== "undefined" ? window.scrollY : 0) {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(SCROLL_KEY, String(Math.max(0, Math.round(y))));
  } catch {
    /* private mode */
  }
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

export function restoreDiscoverScroll(fallback?: number | null) {
  if (typeof window === "undefined") return;
  const y = fallback ?? readDiscoverScroll();
  if (y == null) return;
  const apply = () => {
    window.scrollTo(0, y);
    document.documentElement.scrollTop = y;
    document.body.scrollTop = y;
  };
  apply();
  requestAnimationFrame(() => {
    apply();
    requestAnimationFrame(apply);
  });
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
  rememberDiscoverScroll(y);
  if (lockState) return lockState.y;

  const body = document.body;
  lockState = {
    y,
    prevOverflow: body.style.overflow,
    prevPosition: body.style.position,
    prevTop: body.style.top,
    prevLeft: body.style.left,
    prevRight: body.style.right,
    prevWidth: body.style.width,
  };
  body.style.position = "fixed";
  body.style.top = `-${y}px`;
  body.style.left = "0";
  body.style.right = "0";
  body.style.width = "100%";
  body.style.overflow = "hidden";
  return y;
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

  if (shouldRestore) restoreDiscoverScroll(y);
}

export function isBodyScrollLocked() {
  return lockState != null || document.body.style.position === "fixed";
}
