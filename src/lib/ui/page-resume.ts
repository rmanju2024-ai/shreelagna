import { getDiscoverScrollport, unfreezeDiscoverPort } from "@/lib/ui/discover-scrollport";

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
 * After mobile lock/unlock, heal stuck overflow without disturbing Discover's scrollport.
 */
export function syncBodyScrollLockForResume(root: ParentNode = document): "locked" | "released" | "noop" {
  if (typeof document === "undefined") return "noop";
  if (hasOpenOverlay(root)) {
    if (document.documentElement.style.overflow === "hidden") return "noop";
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    return "locked";
  }
  const had =
    Boolean(document.documentElement.style.overflow) ||
    Boolean(document.body.style.overflow) ||
    Boolean(document.body.style.position);
  document.documentElement.style.removeProperty("overflow");
  document.body.style.removeProperty("overflow");
  document.body.style.removeProperty("position");
  document.body.style.removeProperty("top");
  document.body.style.removeProperty("left");
  document.body.style.removeProperty("right");
  document.body.style.removeProperty("width");
  if (getDiscoverScrollport()) unfreezeDiscoverPort();
  return had ? "released" : "noop";
}

/** @deprecated Prefer syncBodyScrollLockForResume — kept for older call sites/tests. */
export function releaseStaleBodyScrollLock(root: ParentNode = document): boolean {
  return syncBodyScrollLockForResume(root) === "released";
}
