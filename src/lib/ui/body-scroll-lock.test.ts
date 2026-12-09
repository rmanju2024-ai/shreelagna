// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  captureDiscoverScroll,
  holdDiscoverScroll,
  lockBodyScroll,
  readDiscoverPath,
  readDiscoverScroll,
  rememberDiscoverPlace,
  rememberDiscoverScroll,
  restoreDiscoverScroll,
  unlockBodyScroll,
} from "./body-scroll-lock";

afterEach(() => {
  unlockBodyScroll(0, { restore: false });
  document.body.removeAttribute("style");
  sessionStorage.clear();
  vi.restoreAllMocks();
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

  it("locks with position fixed so overflow alone cannot jump to the top", () => {
    vi.spyOn(window, "scrollY", "get").mockReturnValue(1200);
    lockBodyScroll(1200);
    expect(document.body.style.position).toBe("fixed");
    expect(document.body.style.top).toBe("-1200px");
    expect(document.body.style.overflow).toBe("hidden");
    expect(readDiscoverScroll()).toBe(1200);
  });

  it("unlocks and restores the remembered place", () => {
    const scrollTo = vi.fn();
    vi.stubGlobal("scrollTo", scrollTo);
    lockBodyScroll(640);
    unlockBodyScroll();
    expect(document.body.style.position).toBe("");
    expect(scrollTo).toHaveBeenCalledWith(0, 640);
  });

  it("restoreDiscoverScroll reapplies after layout", () => {
    const scrollTo = vi.fn();
    vi.stubGlobal("scrollTo", scrollTo);
    rememberDiscoverScroll(90);
    restoreDiscoverScroll();
    expect(scrollTo).toHaveBeenCalledWith(0, 90);
  });

  it("holdDiscoverScroll keeps reapplying while Next settles", () => {
    vi.useFakeTimers();
    const scrollTo = vi.fn();
    vi.stubGlobal("scrollTo", scrollTo);
    rememberDiscoverScroll(720);
    holdDiscoverScroll(720, 120);
    expect(scrollTo).toHaveBeenCalledWith(0, 720);
    scrollTo.mockClear();
    vi.advanceTimersByTime(60);
    expect(scrollTo).toHaveBeenCalledWith(0, 720);
    vi.useRealTimers();
  });
});
