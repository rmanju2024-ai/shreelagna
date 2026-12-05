// @vitest-environment jsdom

import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ProfilePeek } from "./profile-peek";

const history = vi.hoisted(() => ({ back: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => history }));

it("closes a preview through history without replacing the member’s search, and restores focus", () => {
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
  rerender(<button type="button">View profile</button>);
  expect(document.activeElement?.textContent).toBe("View profile");
  expect(document.body.style.overflow).toBe("");
});
