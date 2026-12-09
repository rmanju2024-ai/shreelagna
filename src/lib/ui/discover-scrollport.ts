/** Isolated Discover list scroller — Next/history only touch window scroll, not this. */

import { isBrowseProfilePath } from "@/lib/nav/scroll-policy";

const Y_KEY = "sl-discover-port-y";
const PATH_KEY = "sl-discover-path";

let portY = 0;
let portPath = "/browse";
let portEl: HTMLElement | null = null;

function pathOnly(path: string) {
  return path.split("?")[0] ?? path;
}

function isDiscoverListPath(path: string) {
  const pathname = pathOnly(path);
  return pathname.startsWith("/browse") && !isBrowseProfilePath(pathname);
}

export function bindDiscoverScrollport(el: HTMLElement | null) {
  portEl = el;
  if (!el) return;
  if (portY > 0 && Math.abs(el.scrollTop - portY) > 1) {
    el.scrollTop = portY;
  } else if (el.scrollTop > 0) {
    portY = el.scrollTop;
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
  portY = Math.max(0, Math.round(y ?? el?.scrollTop ?? portY));

  if (path && isDiscoverListPath(path)) {
    portPath = path;
  } else if (typeof window !== "undefined" && isDiscoverListPath(window.location.pathname)) {
    portPath = `${window.location.pathname}${window.location.search}`;
  }

  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(Y_KEY, String(portY));
    sessionStorage.setItem(PATH_KEY, portPath);
  } catch {
    /* private mode */
  }
}

/** Freeze the list in place under a peek — never resets scrollTop. */
export function freezeDiscoverPort() {
  const el = getDiscoverScrollport();
  if (!el) return readDiscoverPortY();
  rememberDiscoverPort(el.scrollTop);
  el.dataset.frozen = "1";
  el.style.overflow = "hidden";
  el.scrollTop = portY;
  return portY;
}

/** Unfreeze and re-apply the remembered list place. */
export function unfreezeDiscoverPort(y = readDiscoverPortY()) {
  const el = getDiscoverScrollport();
  portY = Math.max(0, Math.round(y));
  if (typeof window !== "undefined") {
    try {
      sessionStorage.setItem(Y_KEY, String(portY));
    } catch {
      /* private mode */
    }
  }
  if (!el) return;
  el.style.removeProperty("overflow");
  delete el.dataset.frozen;
  el.scrollTop = portY;
  rememberDiscoverPort(portY);
}

export function restoreDiscoverPort(y = readDiscoverPortY()) {
  const el = getDiscoverScrollport();
  if (!el || y <= 0) return;
  portY = y;
  el.scrollTop = y;
}
