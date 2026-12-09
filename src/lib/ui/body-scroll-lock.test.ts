// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  captureDiscoverScroll,
  clearDiscoverScrollHold,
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
  clearDiscoverScrollHold();
  unlockBodyScroll(0, { restore: false });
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

  it("holdDiscoverScroll retries a couple times without an interval loop", () => {
    vi.useFakeTimers();
    const scrollTo = vi.fn();
    vi.stubGlobal("scrollTo", scrollTo);
    rememberDiscoverScroll(720);
    holdDiscoverScroll(720);
    expect(scrollTo).toHaveBeenCalledWith(0, 720);
    scrollTo.mockClear();
    vi.advanceTimersByTime(130);
    expect(scrollTo.mock.calls.length).toBeGreaterThanOrEqual(1);
    expect(scrollTo.mock.calls.length).toBeLessThanOrEqual(3);
  });

  it("restoreDiscoverScroll applies immediately", () => {
    const scrollTo = vi.fn();
    vi.stubGlobal("scrollTo", scrollTo);
    rememberDiscoverScroll(90);
    restoreDiscoverScroll();
    expect(scrollTo).toHaveBeenCalledWith(0, 90);
  });
});
