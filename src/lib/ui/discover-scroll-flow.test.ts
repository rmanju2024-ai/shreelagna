// @vitest-environment jsdom

/**
 * Discover must stay visually still: deep scroll → Next jumps to 0 → pin restores.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  captureDiscoverScroll,
  clearDiscoverScrollHold,
  lockBodyScroll,
  pinDiscoverScroll,
  readDiscoverScroll,
  rememberDiscoverPlace,
  unlockBodyScroll,
} from "./body-scroll-lock";

afterEach(() => {
  clearDiscoverScrollHold();
  unlockBodyScroll(0, { restore: false });
  document.documentElement.removeAttribute("style");
  document.documentElement.removeAttribute("data-peek-open");
  document.body.removeAttribute("style");
  sessionStorage.clear();
  vi.restoreAllMocks();
});

describe("Discover peek scroll flow", () => {
  it("keeps the deep list place through open lock without position:fixed", () => {
    const scrollTo = vi.fn();
    vi.stubGlobal("scrollTo", scrollTo);
    let frames = 0;
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      frames += 1;
      if (frames > 3) return 1;
      cb(performance.now() + frames * 50);
      return frames;
    });

    rememberDiscoverPlace(2200, "/browse");
    expect(readDiscoverScroll()).toBe(2200);

    vi.spyOn(window, "scrollY", "get").mockReturnValue(0);
    const lockedAt = captureDiscoverScroll(window.scrollY);
    expect(lockedAt).toBe(2200);
    lockBodyScroll(lockedAt);
    expect(document.body.style.position).not.toBe("fixed");
    expect(document.documentElement.dataset.peekOpen).toBe("1");
    expect(scrollTo).toHaveBeenCalledWith(0, 2200);

    unlockBodyScroll(2200);
    expect(document.documentElement.dataset.peekOpen).toBeUndefined();
    pinDiscoverScroll(50, 2200);
    expect(readDiscoverScroll()).toBe(2200);
  });
});
