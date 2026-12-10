// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DeskNav } from "./desk-nav";
import { DeskLane } from "./desk-lane";

const path = vi.fn(() => "/desk/tickets");

vi.mock("next/navigation", () => ({
  usePathname: () => path(),
}));

afterEach(() => {
  cleanup();
  path.mockReturnValue("/desk/tickets");
});

describe("Desk menu", () => {
  it("shows Queue, Cases and Covers to staff, and Staff only to admin", () => {
    path.mockReturnValue("/desk/ending");
    const { rerender } = render(<DeskNav admin={false} />);
    expect(screen.getByRole("link", { name: "Queue" }).getAttribute("href")).toBe("/desk/profiles");
    expect(screen.getByRole("link", { name: "Cases" }).getAttribute("href")).toBe("/desk/tickets");
    expect(screen.getByRole("navigation", { name: "Staff desk" }).querySelector("[aria-current=page]")?.textContent).toBe("Covers");
    expect(screen.queryByRole("link", { name: "Staff" })).toBeNull();
    rerender(<DeskNav admin />);
    expect(screen.getByRole("link", { name: "Staff" }).getAttribute("href")).toBe("/desk/staff");
  });

  it("stays a compact rail and highlights Cases on the ticket desk", () => {
    render(<DeskNav admin={false} />);
    const nav = screen.getByRole("navigation", { name: "Staff desk" });
    expect(nav.className).toContain("is-rail");
    expect(nav.className).not.toContain("is-hub");
    expect(nav.querySelector("[aria-current=page]")?.textContent).toBe("Cases");
    expect(screen.getByRole("link", { name: "Filters" }).getAttribute("href")).toBe("/desk/look");
  });

  it("highlights the open desk on another page", () => {
    path.mockReturnValue("/desk/look");
    render(<DeskNav admin />);
    const nav = screen.getByRole("navigation", { name: "Staff desk" });
    expect(nav.className).toContain("is-rail");
    expect(nav.querySelector("[aria-current=page]")?.textContent).toBe("Filters");
    expect(screen.getByRole("link", { name: "Cases" }).getAttribute("aria-current")).toBeNull();
  });

  it("keeps Started beside Review and folds uploads into Review status", () => {
    path.mockReturnValue("/desk/profiles");
    render(<DeskLane kind="queue" />);
    expect(screen.getByRole("link", { name: /Started/ }).getAttribute("href")).toBe("/desk/started");
    expect(screen.queryByRole("link", { name: /Media/ })).toBeNull();
    expect(screen.getByRole("navigation", { name: "Profile queues" }).querySelector("[aria-current=page]")?.textContent)
      .toContain("Review");
  });
});
