import { isBodyScrollLocked, lockBodyScroll, readDiscoverScroll, unlockBodyScroll } from "@/lib/ui/body-scroll-lock";

/** Layers that intentionally lock body scroll while open. */
const OPEN_OVERLAY_SELECTOR = [
  ".portrait-peek-layer",
  ".desk-ticket-layer",
  ".pv-lightbox",
  ".pv-mobile-pop",
  ".pv-held-layer",
  ".acting-as-bar-veil",
  '[aria-modal="true"]',
].join(",");

/** True when a modal/peek is still mounted and should keep scroll locked. */
export function hasOpenOverlay(root: ParentNode = document): boolean {
  return Boolean(root.querySelector(OPEN_OVERLAY_SELECTOR));
}

/**
 * After mobile lock/unlock, iOS/Android may restore a frozen page (bfcache) or
 * hard-reload. Overlay unmount cleanup can be skipped, leaving body overflow
 * stuck at hidden — or pagehide may have cleared the lock while a peek is still open.
 */
export function syncBodyScrollLockForResume(root: ParentNode = document): "locked" | "released" | "noop" {
  if (typeof document === "undefined") return "noop";
  if (hasOpenOverlay(root)) {
    if (isBodyScrollLocked()) return "noop";
    lockBodyScroll(readDiscoverScroll() ?? window.scrollY);
    return "locked";
  }
  if (!isBodyScrollLocked() && !document.body.style.overflow && !document.documentElement.style.overflow) {
    return "noop";
  }
  unlockBodyScroll(readDiscoverScroll());
  return "released";
}

/** @deprecated Prefer syncBodyScrollLockForResume — kept for older call sites/tests. */
export function releaseStaleBodyScrollLock(root: ParentNode = document): boolean {
  return syncBodyScrollLockForResume(root) === "released";
}
