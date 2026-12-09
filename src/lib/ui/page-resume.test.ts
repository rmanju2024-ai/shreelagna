// @vitest-environment jsdom

import { afterEach, describe, expect, it } from "vitest";
import { hasOpenOverlay, releaseStaleBodyScrollLock, syncBodyScrollLockForResume } from "./page-resume";
import { unlockBodyScroll } from "./body-scroll-lock";

afterEach(() => {
  document.body.innerHTML = "";
  unlockBodyScroll(0, { restore: false });
  document.documentElement.removeAttribute("style");
  document.documentElement.removeAttribute("data-peek-open");
  document.body.removeAttribute("style");
  sessionStorage.clear();
});

describe("page resume body scroll", () => {
  it("clears a stuck overflow lock when no overlay is open", () => {
    document.body.style.overflow = "hidden";
    expect(releaseStaleBodyScrollLock()).toBe(true);
    expect(document.body.style.overflow).toBe("");
  });

  it("keeps the lock while a peek or dialog layer is still mounted", () => {
    document.documentElement.dataset.peekOpen = "1";
    document.documentElement.style.overflow = "hidden";
    const layer = document.createElement("div");
    layer.className = "portrait-peek-layer";
    document.body.appendChild(layer);
    expect(hasOpenOverlay()).toBe(true);
    expect(releaseStaleBodyScrollLock()).toBe(false);
    expect(document.documentElement.style.overflow).toBe("hidden");
  });

  it("re-locks scroll when a peek is still open after unlock cleared overflow", () => {
    const layer = document.createElement("div");
    layer.className = "portrait-peek-layer";
    document.body.appendChild(layer);
    expect(syncBodyScrollLockForResume()).toBe("locked");
    expect(document.documentElement.dataset.peekOpen).toBe("1");
    expect(document.body.style.position).not.toBe("fixed");
  });
});
