// @vitest-environment jsdom

import { afterEach, describe, expect, it } from "vitest";
import { hasOpenOverlay, releaseStaleBodyScrollLock, syncBodyScrollLockForResume } from "./page-resume";

afterEach(() => {
  document.body.innerHTML = "";
  document.documentElement.removeAttribute("style");
  document.body.removeAttribute("style");
});

describe("page resume body scroll", () => {
  it("clears a stuck overflow lock when no overlay is open", () => {
    document.body.style.overflow = "hidden";
    expect(releaseStaleBodyScrollLock()).toBe(true);
    expect(document.body.style.overflow).toBe("");
  });

  it("keeps overflow while a peek layer is still mounted", () => {
    document.documentElement.style.overflow = "hidden";
    const layer = document.createElement("div");
    layer.className = "portrait-peek-layer";
    document.body.appendChild(layer);
    expect(hasOpenOverlay()).toBe(true);
    expect(releaseStaleBodyScrollLock()).toBe(false);
    expect(document.documentElement.style.overflow).toBe("hidden");
  });

  it("re-locks overflow when a peek is still open after unlock", () => {
    const layer = document.createElement("div");
    layer.className = "portrait-peek-layer";
    document.body.appendChild(layer);
    expect(syncBodyScrollLockForResume()).toBe("locked");
    expect(document.documentElement.style.overflow).toBe("hidden");
  });
});
