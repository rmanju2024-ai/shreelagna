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
 * stuck at hidden. Clear it unless a live overlay is still present.
 */
export function releaseStaleBodyScrollLock(root: ParentNode = document): boolean {
  if (typeof document === "undefined") return false;
  if (hasOpenOverlay(root)) return false;
  if (!document.body.style.overflow) return false;
  document.body.style.removeProperty("overflow");
  return true;
}
