// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HeaderNav } from "./site-nav";
import { InstallAppRoot } from "./install-app";

vi.mock("next/navigation", () => ({
  usePathname: () => "/browse",
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/components/sign-out-button", () => ({
  SignOutButton: ({ className }: { className?: string }) => (
    <button type="button" className={className}>
      Sign out
    </button>
  ),
}));

afterEach(cleanup);

beforeEach(() => {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query.includes("max-width: 820px"),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
});

describe("mobile primary navigation", () => {
  it("portals every More option into a mobile sheet", () => {
    render(
      <InstallAppRoot>
        <HeaderNav overlay={false} user staff chatUnread={2} alertUnread={3} likesPending={1} />
      </InstallAppRoot>,
    );

    fireEvent.click(screen.getByRole("button", { name: /more/i }));

    const menu = screen.getByRole("menu");
    expect(menu.parentElement).toBe(document.body);
    expect(menu.className).toContain("is-mobile-sheet");
    expect(menu.style.position).toBe("fixed");
    for (const label of ["About & Help", "Sign out"]) {
      expect(screen.getByText(label)).toBeTruthy();
    }
    expect(menu.textContent).not.toContain("Desk");
    expect(menu.textContent).not.toContain("AccountHub");
    expect(menu.textContent).not.toContain("Account");
  });

  it("closes the More sheet with Escape or an outside tap", () => {
    render(<HeaderNav overlay={false} user staff={false} />);
    const more = screen.getByRole("button", { name: /more/i });

    fireEvent.click(more);
    const help = screen.getByRole("menuitem", { name: "About & Help" });
    expect(document.activeElement).toBe(help);
    fireEvent.keyDown(help, { key: "ArrowDown" });
    const signOut = screen.getByRole("button", { name: "Sign out" });
    expect(document.activeElement).toBe(signOut);
    fireEvent.keyDown(signOut, { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(more);

    fireEvent.click(more);
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("keeps every member destination available with Inbox on the dock", () => {
    render(<HeaderNav overlay={false} user staff />);
    const nav = screen.getByRole("navigation", { name: "Primary" });
    expect(nav.parentElement).toBe(document.body);
    expect(nav.className).toContain("is-mobile-dock");
    expect(nav.style.position).toBe("fixed");
    expect(nav.style.bottom).toBe("var(--mobile-dock-shift, 0px)");
    for (const label of ["Home", "Account", "Desk", "More"]) {
      expect(nav.textContent).toContain(label);
    }
    expect(nav.textContent).not.toContain("Discover");
    expect(nav.textContent).not.toContain("Inbox");
    expect(screen.getByRole("link", { name: "Desk" }).getAttribute("href")).toBe("/desk");
  });
});

describe("desktop More menu", () => {
  beforeEach(() => {
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  });

  it("portals More under the chip, not as a mobile sheet", () => {
    render(
      <InstallAppRoot>
        <HeaderNav overlay={false} user staff />
      </InstallAppRoot>,
    );

    fireEvent.click(screen.getByRole("button", { name: /more/i }));
    const menu = screen.getByRole("menu");
    expect(menu.parentElement).toBe(document.body);
    expect(menu.className).not.toContain("is-mobile-sheet");
    expect(menu.style.position).toBe("fixed");
    expect(menu.style.bottom).toBe("auto");
    expect(screen.getByText("About & Help")).toBeTruthy();
  });
});
