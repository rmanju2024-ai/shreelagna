// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  lockBodyScroll,
  readDiscoverScroll,
  rememberDiscoverScroll,
  restoreDiscoverScroll,
  unlockBodyScroll,
} from "./body-scroll-lock";

afterEach(() => {
  unlockBodyScroll(0);
  document.body.removeAttribute("style");
  sessionStorage.clear();
  vi.restoreAllMocks();
});

describe("body scroll lock", () => {
  it("remembers Discover scroll for later restore", () => {
    rememberDiscoverScroll(840);
    expect(readDiscoverScroll()).toBe(840);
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
});
