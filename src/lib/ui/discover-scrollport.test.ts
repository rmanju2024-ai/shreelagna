// @vitest-environment jsdom

import { afterEach, describe, expect, it } from "vitest";
import {
  bindDiscoverScrollport,
  freezeDiscoverPort,
  readDiscoverPortY,
  rememberDiscoverPort,
  restoreDiscoverPort,
  unfreezeDiscoverPort,
} from "./discover-scrollport";

afterEach(() => {
  document.body.innerHTML = "";
  sessionStorage.clear();
  bindDiscoverScrollport(null);
});

describe("discover scrollport", () => {
  it("remembers and restores list place on the port, not the window", () => {
    const port = document.createElement("div");
    Object.defineProperty(port, "scrollTop", {
      configurable: true,
      get() {
        return Number(this.getAttribute("data-y") || 0);
      },
      set(value: number) {
        this.setAttribute("data-y", String(value));
      },
    });
    document.body.appendChild(port);
    bindDiscoverScrollport(port);

    port.scrollTop = 1800;
    rememberDiscoverPort();
    expect(readDiscoverPortY()).toBe(1800);

    port.scrollTop = 0;
    restoreDiscoverPort();
    expect(port.scrollTop).toBe(1800);
  });

  it("freezes without resetting scrollTop", () => {
    const port = document.createElement("div");
    Object.defineProperty(port, "scrollTop", {
      configurable: true,
      get() {
        return Number(this.getAttribute("data-y") || 0);
      },
      set(value: number) {
        this.setAttribute("data-y", String(value));
      },
    });
    document.body.appendChild(port);
    bindDiscoverScrollport(port);
    port.scrollTop = 2200;

    expect(freezeDiscoverPort()).toBe(2200);
    expect(port.dataset.frozen).toBe("1");
    expect(port.style.overflow).toBe("hidden");
    expect(port.scrollTop).toBe(2200);

    port.scrollTop = 0;
    unfreezeDiscoverPort();
    expect(port.dataset.frozen).toBeUndefined();
    expect(port.scrollTop).toBe(2200);
  });
});
