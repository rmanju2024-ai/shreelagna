// @vitest-environment jsdom

/**
 * End-to-end unit flow for the Discover scroll bug:
 * scroll deep → open peek (Next may jump to 0) → close → stay deep.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  captureDiscoverScroll,
  holdDiscoverScroll,
  lockBodyScroll,
  readDiscoverScroll,
  rememberDiscoverPlace,
  unlockBodyScroll,
} from "./body-scroll-lock";

afterEach(() => {
  unlockBodyScroll(0, { restore: false });
  document.body.removeAttribute("style");
  sessionStorage.clear();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("Discover peek scroll flow", () => {
  it("keeps the deep list place through open lock and close unlock", () => {
    vi.useFakeTimers();
    const scrollTo = vi.fn();
    vi.stubGlobal("scrollTo", scrollTo);

    // Member scrolled to the last cards.
    rememberDiscoverPlace(2200, "/browse");
    expect(readDiscoverScroll()).toBe(2200);

    // Soft-nav already jumped the window to the top before React mounts the peek.
    vi.spyOn(window, "scrollY", "get").mockReturnValue(0);
    const lockedAt = captureDiscoverScroll(window.scrollY);
    expect(lockedAt).toBe(2200);
    lockBodyScroll(lockedAt);
    expect(document.body.style.top).toBe("-2200px");

    // Close path: unlock + hold restore.
    unlockBodyScroll(2200);
    expect(document.body.style.position).toBe("");
    expect(scrollTo).toHaveBeenCalledWith(0, 2200);

    scrollTo.mockClear();
    holdDiscoverScroll(2200, 100);
    vi.advanceTimersByTime(60);
    expect(scrollTo).toHaveBeenCalledWith(0, 2200);
    expect(readDiscoverScroll()).toBe(2200);
  });
});
