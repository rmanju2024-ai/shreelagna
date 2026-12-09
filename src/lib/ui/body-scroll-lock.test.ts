// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  captureDiscoverScroll,
  clearDiscoverScrollHold,
  lockBodyScroll,
  pinDiscoverScroll,
  readDiscoverPath,
  readDiscoverScroll,
  rememberDiscoverPlace,
  rememberDiscoverScroll,
  restoreDiscoverScroll,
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
  vi.useRealTimers();
});

describe("body scroll lock", () => {
  it("remembers Discover scroll for later restore", () => {
    rememberDiscoverScroll(840);
    expect(readDiscoverScroll()).toBe(840);
  });

  it("does not clobber a deep scroll with post-nav zero", () => {
    rememberDiscoverScroll(1500);
    expect(captureDiscoverScroll(0)).toBe(1500);
    expect(readDiscoverScroll()).toBe(1500);
  });

  it("stores the Discover list path, not a profile peek URL", () => {
    rememberDiscoverPlace(400, "/browse/results?view=smart");
    expect(readDiscoverPath()).toBe("/browse/results?view=smart");
    rememberDiscoverPlace(400, "/browse/profile-abc");
    expect(readDiscoverPath()).toBe("/browse/results?view=smart");
  });

  it("locks with overflow only — never position fixed", () => {
    rememberDiscoverScroll(1200);
    lockBodyScroll(0);
    expect(document.body.style.position).not.toBe("fixed");
    expect(document.documentElement.dataset.peekOpen).toBe("1");
    expect(document.documentElement.style.overflow).toBe("hidden");
    expect(readDiscoverScroll()).toBe(1200);
  });

  it("unlocks and restores the remembered place", () => {
    const scrollTo = vi.fn();
    vi.stubGlobal("scrollTo", scrollTo);
    rememberDiscoverScroll(640);
    lockBodyScroll(640);
    unlockBodyScroll();
    expect(document.documentElement.dataset.peekOpen).toBeUndefined();
    expect(scrollTo).toHaveBeenCalledWith(0, 640);
  });

  it("pinDiscoverScroll fights a jump back to the top briefly", () => {
    const scrollTo = vi.fn();
    vi.stubGlobal("scrollTo", scrollTo);
    let frames = 0;
    vi.spyOn(window, "scrollY", "get").mockReturnValue(0);
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      frames += 1;
      if (frames > 3) return 1;
      cb(performance.now() + frames * 40);
      return frames;
    });
    rememberDiscoverScroll(720);
    pinDiscoverScroll(100, 720);
    expect(scrollTo).toHaveBeenCalledWith(0, 720);
  });

  it("restoreDiscoverScroll applies immediately", () => {
    const scrollTo = vi.fn();
    vi.stubGlobal("scrollTo", scrollTo);
    rememberDiscoverScroll(90);
    restoreDiscoverScroll();
    expect(scrollTo).toHaveBeenCalledWith(0, 90);
  });
});
