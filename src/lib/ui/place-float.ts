import type { CSSProperties } from "react";

/** Space reserved for the site footer and the mobile tab bar. */
export function chromeBottomGap(): number {
  if (typeof window === "undefined") return 88;
  return window.matchMedia("(max-width: 820px)").matches ? 96 : 80;
}

function isLaptopViewport() {
  return typeof window !== "undefined" && window.matchMedia("(min-width: 821px)").matches;
}

/**
 * Place a floating menu in the viewport.
 * Prefer opening below the trigger so Done stays clear of the field; flip up only when below is tight.
 */
export function placeFloat(
  trigger: HTMLElement,
  opts?: { minWidth?: number; maxWidth?: number; maxHeightCap?: number; preferUp?: boolean },
): CSSProperties {
  const box = trigger.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const gap = chromeBottomGap();
  const laptop = isLaptopViewport();
  const minWidth = opts?.minWidth ?? (laptop ? 16 * 16 : 13 * 16);
  const maxWidth = opts?.maxWidth ?? (laptop ? 32 * 16 : vw - 16);
  const cap = opts?.maxHeightCap ?? (laptop ? 26 * 16 : 22 * 16);
  const width = Math.min(Math.max(box.width, minWidth), maxWidth, vw - 24);
  const left = Math.min(Math.max(12, box.left), vw - width - 12);
  const edge = 10;
  const below = vh - box.bottom - gap;
  const above = box.top - edge;
  const need = laptop ? 300 : 260;
  const openUp = opts?.preferUp
    ? above >= below
    : below < need && above > below;
  const available = Math.max(0, openUp ? above : below);
  // Never taller than free space — list shrinks so Done stays visible.
  const maxHeight = Math.max(8 * 16, Math.min(cap, available));
  return {
    position: "fixed",
    zIndex: 12050,
    left,
    width,
    maxHeight,
    top: openUp ? undefined : box.bottom + 8,
    bottom: openUp ? vh - box.top + 8 : undefined,
  };
}

/** Compact More menu, aligned to the More chip (top overlay or bottom bar). */
export function placeMoreMenu(trigger: HTMLElement): CSSProperties {
  const box = trigger.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const width = Math.min(13.25 * 16, vw - 16);
  const left = Math.min(Math.max(8, box.right - width), vw - width - 8);
  const openDown = box.top < vh * 0.55;
  const room = openDown ? vh - box.bottom - 12 : box.top - 12;
  if (openDown) {
    return {
      position: "fixed",
      zIndex: 1100,
      left,
      width,
      maxHeight: Math.min(14.5 * 16, Math.max(8 * 16, room)),
      top: box.bottom + 8,
      bottom: "auto",
    };
  }
  return {
    position: "fixed",
    zIndex: 1100,
    left,
    width,
    maxHeight: Math.min(14.5 * 16, Math.max(8 * 16, room)),
    top: "auto",
    bottom: vh - box.top + 8,
  };
}
