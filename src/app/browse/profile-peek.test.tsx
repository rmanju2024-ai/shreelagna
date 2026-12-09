// @vitest-environment jsdom

import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ProfilePeek } from "./profile-peek";

const history = vi.hoisted(() => ({ back: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => history }));

it("closes a preview by replacing to the list without scrolling, and restores focus", () => {
  sessionStorage.setItem("sl-discover-scroll", "880");
  sessionStorage.setItem("sl-discover-path", "/browse");
  const scrollTo = vi.fn();
  vi.stubGlobal("scrollTo", scrollTo);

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
  expect(history.replace).toHaveBeenCalledWith("/browse", { scroll: false });
  expect(history.back).not.toHaveBeenCalled();
  expect(scrollTo).toHaveBeenCalledWith(0, 880);
  rerender(<button type="button">View profile</button>);
  expect(document.activeElement?.textContent).toBe("View profile");
  expect(document.body.style.overflow).toBe("");
  vi.unstubAllGlobals();
});
