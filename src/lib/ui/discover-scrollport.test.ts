// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  bindDiscoverScrollport,
  freezeDiscoverPort,
  readDiscoverPortY,
  rememberDiscoverPort,
  resetDiscoverScrollportState,
  restoreDiscoverPort,
  unfreezeDiscoverPort,
} from "./discover-scrollport";

function makePort(startY = 0) {
  const port = document.createElement("div");
  port.setAttribute("data-discover-scrollport", "");
  Object.defineProperty(port, "clientHeight", { configurable: true, value: 400 });
  Object.defineProperty(port, "scrollHeight", { configurable: true, value: 4000 });
  Object.defineProperty(port, "scrollTop", {
    configurable: true,
    get() {
      return Number(this.getAttribute("data-y") || 0);
    },
    set(value: number) {
      this.setAttribute("data-y", String(value));
    },
  });
  port.scrollTop = startY;
  document.body.appendChild(port);
  bindDiscoverScrollport(port);
  return port;
}

afterEach(() => {
  document.body.innerHTML = "";
  resetDiscoverScrollportState();
  vi.restoreAllMocks();
});

describe("discover scrollport", () => {
  it("remembers and restores list place on the port", () => {
    const port = makePort(0);
    port.scrollTop = 1800;
    rememberDiscoverPort();
    expect(readDiscoverPortY()).toBe(1800);

    port.scrollTop = 0;
    restoreDiscoverPort();
    expect(port.scrollTop).toBe(1800);
  });

  it("freezes without using overflow:hidden (that resets scrollTop)", () => {
    const port = makePort(2200);
    expect(freezeDiscoverPort()).toBe(2200);
    expect(port.dataset.frozen).toBe("1");
    expect(port.style.overflow).toBe("");
    expect(port.scrollTop).toBe(2200);

    // Simulate a bad nudge while open.
    port.scrollTop = 0;
    unfreezeDiscoverPort();
    expect(port.dataset.frozen).toBeUndefined();
    expect(port.scrollTop).toBe(2200);
  });

  it("blocks wheel while frozen so the list cannot move under the peek", () => {
    const port = makePort(900);
    freezeDiscoverPort();
    const event = new Event("wheel", { cancelable: true });
    port.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    unfreezeDiscoverPort();
  });
});
