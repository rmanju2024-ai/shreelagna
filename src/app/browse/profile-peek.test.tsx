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
  document.documentElement.removeAttribute("data-peek-open");
  document.documentElement.removeAttribute("style");
  document.body.removeAttribute("style");
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("closes with history back so Discover stays mounted, and restores scroll", async () => {
  vi.useFakeTimers();
  sessionStorage.setItem("sl-discover-scroll", "880");
  sessionStorage.setItem("sl-discover-path", "/browse");
  const scrollTo = vi.fn();
  vi.stubGlobal("scrollTo", scrollTo);
  let frames = 0;
  vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
    frames += 1;
    if (frames > 4) return 1;
    cb(performance.now() + frames * 100);
    return frames;
  });
  vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});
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
  expect(document.documentElement.dataset.peekOpen).toBe("1");
  expect(document.body.style.position).not.toBe("fixed");

  fireEvent.keyDown(screen.getByRole("button", { name: "Close" }), { key: "Escape" });
  expect(history.back).toHaveBeenCalledOnce();
  expect(history.replace).not.toHaveBeenCalled();
  expect(scrollTo).toHaveBeenCalledWith(0, 880);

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
});
