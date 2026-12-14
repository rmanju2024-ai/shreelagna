/**
 * Discover list place under soft profile peeks.
 *
 * Important: never set overflow:hidden on the scrollport — browsers reset scrollTop.
 * Freeze by blocking wheel/touch only, and restore Y after close.
 */

import { isBrowseProfilePath } from "@/lib/nav/scroll-policy";

const Y_KEY = "sl-discover-port-y";
const PATH_KEY = "sl-discover-path";

let portY = 0;
let portPath = "/browse";
let portEl: HTMLElement | null = null;
let frozen = false;
let blockWheel: ((event: Event) => void) | null = null;
let blockTouch: ((event: Event) => void) | null = null;

function isDiscoverListPath(path: string) {
  const pathname = path.split("?")[0] ?? path;
  return pathname.startsWith("/browse") && !isBrowseProfilePath(pathname);
}

function liveScrollY(el: HTMLElement | null = getDiscoverScrollport()) {
  if (el && el.scrollHeight > el.clientHeight + 1) return el.scrollTop;
  if (typeof window !== "undefined") return window.scrollY || document.documentElement.scrollTop || 0;
  return 0;
}

function persist(y: number, path = portPath) {
  portY = Math.max(0, Math.round(y));
  if (isDiscoverListPath(path)) portPath = path;
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(Y_KEY, String(portY));
    sessionStorage.setItem(PATH_KEY, portPath);
  } catch {
    /* private mode */
  }
}

export function bindDiscoverScrollport(el: HTMLElement | null) {
  if (!el) {
    detachScrollBlockers(portEl);
    portEl = null;
    frozen = false;
    return;
  }
  portEl = el;
  const y = readDiscoverPortY();
  if (y > 0) el.scrollTop = y;
  else if (el.scrollTop > 0) persist(el.scrollTop);
}

/** Test helper — clears in-memory place between cases. */
export function resetDiscoverScrollportState() {
  detachScrollBlockers(portEl);
  portEl = null;
  portY = 0;
  portPath = "/browse";
  frozen = false;
  if (typeof window !== "undefined") {
    try {
      sessionStorage.removeItem(Y_KEY);
      sessionStorage.removeItem(PATH_KEY);
    } catch {
      /* private mode */
    }
  }
}

export function getDiscoverScrollport() {
  return portEl ?? (typeof document !== "undefined"
    ? document.querySelector<HTMLElement>("[data-discover-scrollport]")
    : null);
}

export function readDiscoverPortY() {
  if (portY > 0) return portY;
  if (typeof window === "undefined") return 0;
  try {
    const raw = sessionStorage.getItem(Y_KEY);
    const y = raw ? Number(raw) : 0;
    return Number.isFinite(y) && y > 0 ? y : 0;
  } catch {
    return 0;
  }
}

export function readDiscoverPortPath() {
  if (isDiscoverListPath(portPath)) return portPath;
  if (typeof window === "undefined") return "/browse";
  try {
    const raw = sessionStorage.getItem(PATH_KEY);
    return raw && isDiscoverListPath(raw) ? raw : "/browse";
  } catch {
    return "/browse";
  }
}

export function rememberDiscoverPort(y?: number, path?: string) {
  const el = getDiscoverScrollport();
  const next = y ?? liveScrollY(el);
  const listPath =
    path && isDiscoverListPath(path)
      ? path
      : typeof window !== "undefined" && isDiscoverListPath(window.location.pathname)
        ? `${window.location.pathname}${window.location.search}`
        : portPath;
  persist(next, listPath);
}

/** Apply saved place to port and/or window — whichever is actually scrolling. */
export function restoreDiscoverPort(y = readDiscoverPortY()) {
  if (y <= 0 || typeof window === "undefined") return;
  portY = Math.max(0, Math.round(y));
  const el = getDiscoverScrollport();
  if (el) el.scrollTop = portY;
  // Fallback when the port is not the active scroller (CSS height miss).
  if (!el || el.scrollHeight <= el.clientHeight + 1) {
    window.scrollTo(0, portY);
    document.documentElement.scrollTop = portY;
    document.body.scrollTop = portY;
  }
  persist(portY);
}

/** Jump to the first profile — restoreDiscoverPort ignores 0. */
export function scrollDiscoverPortToTop() {
  portY = 0;
  persist(0);
  const el = getDiscoverScrollport();
  if (el) el.scrollTop = 0;
  if (typeof window !== "undefined") {
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }
}

function detachScrollBlockers(el: HTMLElement | null) {
  if (!el) return;
  if (blockWheel) el.removeEventListener("wheel", blockWheel);
  if (blockTouch) el.removeEventListener("touchmove", blockTouch);
  blockWheel = null;
  blockTouch = null;
}

/**
 * Freeze list interaction without changing overflow (overflow:hidden resets scrollTop).
 */
export function freezeDiscoverPort() {
  const el = getDiscoverScrollport();
  const y = liveScrollY(el);
  persist(y);
  frozen = true;
  if (!el) return portY;

  el.dataset.frozen = "1";
  detachScrollBlockers(el);
  blockWheel = (event) => {
    event.preventDefault();
  };
  blockTouch = (event) => {
    event.preventDefault();
  };
  el.addEventListener("wheel", blockWheel, { passive: false });
  el.addEventListener("touchmove", blockTouch, { passive: false });
  // Re-assert place in case anything already nudged it.
  el.scrollTop = portY;
  return portY;
}

export function unfreezeDiscoverPort(y = readDiscoverPortY()) {
  const el = getDiscoverScrollport();
  frozen = false;
  persist(y);
  if (el) {
    detachScrollBlockers(el);
    delete el.dataset.frozen;
  }
  restoreDiscoverPort(portY);
}

export function isDiscoverPortFrozen() {
  return frozen;
}
