// @vitest-environment jsdom

import { beforeEach, describe, expect, it, vi } from "vitest";
import { placeFloat, placeMoreMenu, placeSelectMenu } from "./place-float";

function trigger(box: { top: number; right: number; bottom: number; left: number; width: number; height: number }) {
  return {
    getBoundingClientRect: () => box,
  } as HTMLElement;
}

beforeEach(() => {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query.includes("min-width: 821px"),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  });
});

describe("placeFloat", () => {
  it("opens below mid-page fields so Done stays clear of the trigger", () => {
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 1280 });
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 900 });
    const style = placeFloat(
      trigger({ top: 320, right: 620, bottom: 368, left: 280, width: 340, height: 48 }),
      { minWidth: 22 * 16, maxHeightCap: 26 * 16 },
    );
    expect(style.top).toBe(376);
    expect(style.bottom).toBeUndefined();
    expect(Number(style.maxHeight)).toBeLessThanOrEqual(26 * 16);
  });

  it("flips upward only when space below is tight", () => {
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 1280 });
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 900 });
    const style = placeFloat(
      trigger({ top: 720, right: 620, bottom: 768, left: 280, width: 340, height: 48 }),
      { minWidth: 22 * 16, maxHeightCap: 26 * 16 },
    );
    expect(style.top).toBeUndefined();
    expect(style.bottom).toBe(900 - 720 + 8);
  });
});

describe("placeSelectMenu", () => {
  it("gives laptop rich menus a definite height so the option list cannot collapse", () => {
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 1280 });
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 900 });
    const style = placeSelectMenu(
      trigger({ top: 280, right: 640, bottom: 328, left: 300, width: 340, height: 48 }),
      { rich: true, minWidth: 22 * 16 },
    );
    expect(style.top).toBe(336);
    expect(Number(style.height)).toBeGreaterThanOrEqual(22 * 16);
    expect(style["--select-menu-height"]).toMatch(/px$/);
  });

  it("uses a phone bottom sheet with room for find, bands, list, and Done", () => {
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    });
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 390 });
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 844 });
    const style = placeSelectMenu(
      trigger({ top: 420, right: 360, bottom: 468, left: 24, width: 336, height: 48 }),
      { rich: true },
    );
    expect(style.top).toBeUndefined();
    expect(Number(style.bottom)).toBeGreaterThan(80);
    expect(Number(style.height)).toBeGreaterThanOrEqual(22 * 16);
  });
});

describe("placeMoreMenu", () => {
  it("opens under a top More chip and lines up with its right edge", () => {
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 390 });
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 800 });
    const style = placeMoreMenu(
      trigger({ top: 12, right: 382, bottom: 64, left: 302, width: 80, height: 52 }),
    );
    expect(style.position).toBe("fixed");
    expect(style.zIndex).toBe(12050);
    expect(style.top).toBe(72);
    expect(style.bottom).toBe("auto");
    expect(Number(style.left) + Number(style.width)).toBeLessThanOrEqual(390 - 8);
  });

  it("opens above a bottom More chip", () => {
    const vh = window.innerHeight || 800;
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 800 });
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 390 });
    const style = placeMoreMenu(
      trigger({ top: 730, right: 380, bottom: 788, left: 300, width: 80, height: 58 }),
    );
    expect(style.top).toBe("auto");
    expect(style.bottom).toBe(800 - 730 + 8);
    expect(style.zIndex).toBe(12050);
    void vh;
  });
});
