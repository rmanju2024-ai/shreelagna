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
 * Prefer opening below the trigger; flip up only when below is tight.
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
  const openUp = opts?.preferUp ? above >= below : below < need && above > below;
  const available = Math.max(0, openUp ? above : below);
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

type SelectMenuStyle = CSSProperties & { ["--select-menu-height"]?: string };

function panelBox(
  left: number,
  width: number,
  height: number,
  anchor: { top?: number; bottom?: number },
): SelectMenuStyle {
  return {
    position: "fixed",
    zIndex: 12050,
    left,
    width,
    height,
    maxHeight: height,
    top: anchor.top,
    bottom: anchor.bottom,
    ["--select-menu-height"]: `${height}px`,
  };
}

/**
 * Place find / letter-band / Done pickers so the option list never collapses.
 * Phone: bottom sheet with a definite height. Laptop: anchored panel with guaranteed list room.
 */
export function placeSelectMenu(
  trigger: HTMLElement,
  opts?: { rich?: boolean; minWidth?: number; maxWidth?: number },
): SelectMenuStyle {
  const box = trigger.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const gap = chromeBottomGap();
  const laptop = isLaptopViewport();
  const rich = opts?.rich ?? false;
  const minWidth = opts?.minWidth ?? (laptop ? 16 * 16 : 13 * 16);
  const maxWidth = opts?.maxWidth ?? (laptop ? 34 * 16 : vw - 20);

  // Tools + Done stay fixed; list needs its own vertical budget.
  const chrome = rich ? 11.25 * 16 : 3.25 * 16;
  const minList = rich ? 11 * 16 : 7.5 * 16;
  const minPanel = chrome + minList;
  const cap = laptop ? 34 * 16 : Math.min(28 * 16, vh * 0.72);
  const width = Math.min(Math.max(box.width, minWidth), maxWidth, vw - (laptop ? 24 : 16));
  const left = Math.min(Math.max(laptop ? 12 : 8, laptop ? box.left : Math.round((vw - width) / 2)), vw - width - (laptop ? 12 : 8));

  if (!laptop && rich) {
    // Fill the space between the header and the tab bar so many rows stay visible.
    const height = Math.max(minPanel, vh - gap - 6 - 64);
    return panelBox(left, width, height, { bottom: gap + 6, top: undefined });
  }

  const edge = 12;
  const below = vh - box.bottom - gap;
  const above = box.top - edge;
  const best = Math.max(below, above);

  // Not enough room beside the field — center a definite-height panel in the viewport.
  if (best < minPanel) {
    const height = Math.min(cap, Math.max(minPanel, vh - gap - 24));
    const top = Math.max(edge, Math.round((vh - gap - height) / 2));
    return panelBox(left, width, height, { top, bottom: undefined });
  }

  const openUp = below < minPanel && above >= below;
  const space = openUp ? above : below;
  const height = Math.min(cap, Math.max(minPanel, space));
  return panelBox(left, width, height, openUp ? { bottom: vh - box.top + 8, top: undefined } : { top: box.bottom + 8, bottom: undefined });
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
  // Above the phone dock (z-index 9990) so More never sits under the tab bar.
  const zIndex = 12050;
  if (openDown) {
    return {
      position: "fixed",
      zIndex,
      left,
      width,
      maxHeight: Math.min(14.5 * 16, Math.max(8 * 16, room)),
      top: box.bottom + 8,
      bottom: "auto",
    };
  }
  return {
    position: "fixed",
    zIndex,
    left,
    width,
    maxHeight: Math.min(14.5 * 16, Math.max(8 * 16, room)),
    top: "auto",
    bottom: vh - box.top + 8,
  };
}
