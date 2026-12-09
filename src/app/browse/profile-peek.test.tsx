// @vitest-environment jsdom

import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ProfilePeek } from "./profile-peek";

const history = vi.hoisted(() => ({ back: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => history }));

afterEach(() => {
  history.back.mockReset();
  history.replace.mockReset();
  sessionStorage.clear();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("closes with history back (not an immediate replace) and restores scroll", async () => {
  vi.useFakeTimers();
  sessionStorage.setItem("sl-discover-scroll", "880");
  sessionStorage.setItem("sl-discover-path", "/browse");
  const scrollTo = vi.fn();
  vi.stubGlobal("scrollTo", scrollTo);
  Object.defineProperty(window, "location", {
    configurable: true,
    value: { ...window.location, pathname: "/browse/profile-1", search: "" },
  });

  const { rerender } = render(<button type="button">View profile</button>);
  const opener = screen.getByRole("button", { name: "View profile" });
  opener.focus();
  rerender(<>
    <button type="button">View profile</button>
    <ProfilePeek><p>Member details</p></ProfilePeek>
  </>);
  const close = screen.getByRole("button", { name: "Close" });
  expect(document.activeElement).toBe(close);

  fireEvent.keyDown(close, { key: "Escape" });
  expect(history.back).toHaveBeenCalledOnce();
  expect(history.replace).not.toHaveBeenCalled();
  expect(scrollTo).toHaveBeenCalledWith(0, 880);

  // Simulate successful soft close before the fallback timer.
  Object.defineProperty(window, "location", {
    configurable: true,
    value: { ...window.location, pathname: "/browse", search: "" },
  });
  await act(async () => {
    vi.advanceTimersByTime(300);
  });
  expect(history.replace).not.toHaveBeenCalled();
  expect(history.back).toHaveBeenCalledOnce();

  rerender(<button type="button">View profile</button>);
  expect(document.activeElement?.textContent).toBe("View profile");
  expect(document.body.style.overflow).toBe("");
});

it("falls back to a single replace only if back left the peek open", async () => {
  vi.useFakeTimers();
  sessionStorage.setItem("sl-discover-scroll", "500");
  sessionStorage.setItem("sl-discover-path", "/browse");
  vi.stubGlobal("scrollTo", vi.fn());
  Object.defineProperty(window, "location", {
    configurable: true,
    value: { ...window.location, pathname: "/browse/profile-1", search: "" },
  });

  render(<ProfilePeek><p>Member details</p></ProfilePeek>);
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  expect(history.back).toHaveBeenCalledOnce();

  await act(async () => {
    vi.advanceTimersByTime(300);
  });
  expect(history.replace).toHaveBeenCalledOnce();
  expect(history.replace).toHaveBeenCalledWith("/browse", { scroll: false });
});
