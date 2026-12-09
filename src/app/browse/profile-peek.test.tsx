// @vitest-environment jsdom

import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ProfilePeek } from "./profile-peek";
import { bindDiscoverScrollport, readDiscoverPortY, rememberDiscoverPort } from "@/lib/ui/discover-scrollport";

const history = vi.hoisted(() => ({ back: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => history }));

afterEach(() => {
  history.back.mockReset();
  history.replace.mockReset();
  sessionStorage.clear();
  document.body.innerHTML = "";
  document.documentElement.removeAttribute("style");
  document.body.removeAttribute("style");
  bindDiscoverScrollport(null);
  vi.useRealTimers();
});

it("closes with history back and keeps the discover scrollport place", async () => {
  vi.useFakeTimers();
  const port = document.createElement("div");
  port.setAttribute("data-discover-scrollport", "");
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
  port.scrollTop = 1900;
  rememberDiscoverPort();
  expect(readDiscoverPortY()).toBe(1900);

  Object.defineProperty(window, "location", {
    configurable: true,
    value: { ...window.location, pathname: "/browse/profile-1", search: "" },
  });

  render(<ProfilePeek><p>Member details</p></ProfilePeek>);
  expect(port.dataset.frozen).toBe("1");
  expect(port.scrollTop).toBe(1900);

  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  expect(history.back).toHaveBeenCalledOnce();
  expect(history.replace).not.toHaveBeenCalled();
  expect(port.scrollTop).toBe(1900);

  Object.defineProperty(window, "location", {
    configurable: true,
    value: { ...window.location, pathname: "/browse", search: "" },
  });
  await act(async () => {
    vi.advanceTimersByTime(300);
  });
  expect(history.replace).not.toHaveBeenCalled();
  expect(port.scrollTop).toBe(1900);
});
