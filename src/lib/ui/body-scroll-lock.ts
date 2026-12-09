import { isBrowseProfilePath } from "@/lib/nav/scroll-policy";

const SCROLL_KEY = "sl-discover-scroll";
const PATH_KEY = "sl-discover-path";

/** In-memory place — survives Next soft-nav better than reading window after it jumped. */
let memoryY = 0;
let memoryPath = "/browse";
let pinFrame = 0;
let locked = false;
let prevHtmlOverflow = "";
let prevBodyOverflow = "";

function currentPath() {
  if (typeof window === "undefined") return "/browse";
  return `${window.location.pathname}${window.location.search}`;
}

function persist(y: number, path = memoryPath) {
  memoryY = Math.max(0, Math.round(y));
  memoryPath = path;
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(SCROLL_KEY, String(memoryY));
    if (path.startsWith("/browse") && !isBrowseProfilePath(path.split("?")[0] ?? path)) {
      sessionStorage.setItem(PATH_KEY, path);
    }
  } catch {
    /* private mode */
  }
}

function readPersistedY(): number {
  if (memoryY > 0) return memoryY;
  if (typeof window === "undefined") return 0;
  try {
    const raw = sessionStorage.getItem(SCROLL_KEY);
    const y = raw == null || raw === "" ? 0 : Number(raw);
    return Number.isFinite(y) && y > 0 ? y : 0;
  } catch {
    return 0;
  }
}

/** Remember Discover window scroll so peek open/close cannot lose the list place. */
export function rememberDiscoverScroll(y = typeof window !== "undefined" ? window.scrollY : 0) {
  if (typeof window === "undefined") return;
  if (isBrowseProfilePath(window.location.pathname)) return;
  persist(y, currentPath());
}

export function rememberDiscoverPath(path = currentPath()) {
  if (typeof window === "undefined") return;
  try {
    if (!path.startsWith("/browse")) return;
    if (isBrowseProfilePath(path.split("?")[0] ?? path)) return;
    memoryPath = path;
    sessionStorage.setItem(PATH_KEY, path);
  } catch {
    /* private mode */
  }
}

export function rememberDiscoverPlace(
  y = typeof window !== "undefined" ? window.scrollY : 0,
  path = currentPath(),
) {
  if (typeof window === "undefined") return;
  if (isBrowseProfilePath((path.split("?")[0] ?? path))) {
    persist(y, memoryPath || "/browse");
    return;
  }
  persist(y, path);
}

/**
 * Capture scroll for a peek open.
 * Prefer the in-memory place when Next has already jumped the window to 0.
 */
export function captureDiscoverScroll(y = typeof window !== "undefined" ? window.scrollY : 0) {
  const remembered = readPersistedY();
  if (y <= 0 && remembered > 0) return remembered;
  if (y > 0) persist(y, memoryPath || currentPath());
  return y > 0 ? y : remembered;
}

export function readDiscoverScroll(): number | null {
  const y = readPersistedY();
  return y > 0 ? y : null;
}

export function readDiscoverPath(): string | null {
  if (memoryPath.startsWith("/browse") && !isBrowseProfilePath(memoryPath.split("?")[0] ?? memoryPath)) {
    return memoryPath;
  }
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
  const y = fallback ?? readPersistedY();
  if (y <= 0) return;
  window.scrollTo(0, y);
  document.documentElement.scrollTop = y;
  document.body.scrollTop = y;
}

/** Stop any active pin loop. */
export function clearDiscoverScrollHold() {
  if (typeof window === "undefined") return;
  if (pinFrame) {
    window.cancelAnimationFrame(pinFrame);
    pinFrame = 0;
  }
}

/**
 * Keep the Discover list visually still while the soft peek mounts.
 * Next often scrolls the window to 0 on intercept — pin fights that briefly.
 */
export function pinDiscoverScroll(ms = 700, y?: number | null) {
  if (typeof window === "undefined") return;
  const target = y ?? readPersistedY();
  if (target <= 0) return;
  clearDiscoverScrollHold();
  const start = performance.now();
  const tick = () => {
    if (Math.abs(window.scrollY - target) > 1) {
      window.scrollTo(0, target);
      document.documentElement.scrollTop = target;
      document.body.scrollTop = target;
    }
    if (performance.now() - start < ms) {
      pinFrame = window.requestAnimationFrame(tick);
    } else {
      pinFrame = 0;
    }
  };
  pinFrame = window.requestAnimationFrame(tick);
}

/** @deprecated Use pinDiscoverScroll — kept for older call sites/tests. */
export function holdDiscoverScroll(y?: number | null) {
  pinDiscoverScroll(180, y);
}

/**
 * Soft lock: overflow only. Do NOT use position:fixed — that reflows Discover
 * and is what made the list jump / feel like a refresh.
 */
export function lockBodyScroll(y = typeof window !== "undefined" ? window.scrollY : 0) {
  if (typeof document === "undefined") return y;
  const saved = captureDiscoverScroll(y);
  if (locked) {
    restoreDiscoverScroll(saved);
    return saved;
  }
  locked = true;
  prevHtmlOverflow = document.documentElement.style.overflow;
  prevBodyOverflow = document.body.style.overflow;
  document.documentElement.dataset.peekOpen = "1";
  document.documentElement.style.overflow = "hidden";
  document.body.style.overflow = "hidden";
  restoreDiscoverScroll(saved);
  pinDiscoverScroll(400, saved);
  return saved;
}

export function unlockBodyScroll(restoreY?: number | null, opts?: { restore?: boolean }) {
  if (typeof document === "undefined") return;
  const y = restoreY ?? (locked ? memoryY : null) ?? readPersistedY();
  const shouldRestore = opts?.restore !== false;

  if (locked) {
    document.documentElement.style.overflow = prevHtmlOverflow;
    document.body.style.overflow = prevBodyOverflow;
    delete document.documentElement.dataset.peekOpen;
    locked = false;
  } else {
    document.documentElement.style.removeProperty("overflow");
    document.body.style.removeProperty("overflow");
    delete document.documentElement.dataset.peekOpen;
  }

  // Clear any leftover fixed-lock styles from older builds.
  document.body.style.removeProperty("position");
  document.body.style.removeProperty("top");
  document.body.style.removeProperty("left");
  document.body.style.removeProperty("right");
  document.body.style.removeProperty("width");

  if (shouldRestore && y > 0) {
    persist(y, memoryPath);
    restoreDiscoverScroll(y);
    pinDiscoverScroll(250, y);
  }
}

export function isBodyScrollLocked() {
  return locked || document.documentElement.dataset.peekOpen === "1";
}
