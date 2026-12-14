// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HeaderNav } from "./site-nav";
import { InstallAppRoot } from "./install-app";

const navigation = vi.hoisted(() => ({ pathname: "/browse" }));
vi.mock("next/navigation", () => ({
  usePathname: () => navigation.pathname,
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
  navigation.pathname = "/browse";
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

describe("laptop primary navigation", () => {
  it("keeps the bar in the header, not as a phone dock", () => {
    const { container } = render(<HeaderNav overlay={false} user staff />);
    const nav = screen.getByRole("navigation", { name: "Primary" });
    expect(nav.className).not.toContain("is-mobile-dock");
    expect(nav.parentElement).not.toBe(document.body);
    expect(container.querySelector(".site-nav")).toBe(nav);
    expect(nav.getAttribute("style")).toBeNull();
  });

  it("lets a signed-in member reach Discover, Inbox and Account from the laptop bar", () => {
    render(<HeaderNav overlay={false} user staff={false} chatUnread={2} alertUnread={3} likesPending={1} />);
    const nav = screen.getByRole("navigation", { name: "Primary" });
    expect(screen.getByRole("link", { name: "Home" }).getAttribute("href")).toBe("/");
    expect(screen.queryByRole("link", { name: "Discover" })).toBeNull();
    expect(screen.getByText("Discover")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Inbox/ }).getAttribute("href")).toBe("/app/chat");
    expect(screen.getByRole("link", { name: "Account" }).getAttribute("href")).toBe("/app/account");
    expect(nav.textContent).toContain("6");
    expect(screen.queryByRole("link", { name: "Desk" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Sign in" })).toBeNull();
  });

  it("shows Sign in instead of Inbox for a guest on a laptop", () => {
    render(<HeaderNav overlay={false} user={false} staff={false} />);
    expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe("/login");
    expect(screen.queryByRole("link", { name: /Inbox/ })).toBeNull();
    expect(screen.queryByRole("link", { name: "Account" })).toBeNull();
  });

  it("keeps Account and support reachable before the first profile is created", () => {
    render(<HeaderNav overlay={false} user staff={false} needsProfile />);
    expect(screen.getByRole("link", { name: "Account" }).getAttribute("href")).toBe("/app/account");
    expect(screen.getByRole("link", { name: "Discover" }).getAttribute("href")).toBe("/app/profiles/new?from=discover");
    expect(screen.getByRole("link", { name: "Inbox" }).getAttribute("href")).toBe("/app/profiles/new?from=inbox");
  });

  it("highlights Account on a child page while keeping the hub link available", () => {
    navigation.pathname = "/app/settings/closing";
    render(<HeaderNav overlay={false} user staff={false} />);
    const account = screen.getByRole("link", { name: "Account" });
    expect(account.classList.contains("is-on")).toBe(true);
    expect(account.getAttribute("href")).toBe("/app/account");
  });

  it("sends signed-in members to in-app Help from More", () => {
    render(
      <InstallAppRoot>
        <HeaderNav overlay={false} user staff={false} />
      </InstallAppRoot>,
    );
    fireEvent.click(screen.getByRole("button", { name: /more/i }));
    expect(screen.getByRole("menuitem", { name: "About & Help" }).getAttribute("href")).toBe("/app/help");
  });

  it("opens More as a desktop flyout with About and Sign out", () => {
    render(
      <InstallAppRoot>
        <HeaderNav overlay={false} user staff />
      </InstallAppRoot>,
    );
    fireEvent.click(screen.getByRole("button", { name: /more/i }));
    const menu = screen.getByRole("menu");
    expect(menu.className).not.toContain("is-mobile-sheet");
    expect(screen.getByRole("menuitem", { name: "About & Help" }).getAttribute("href")).toBe("/app/help");
    expect(screen.getByRole("link", { name: "Desk" }).getAttribute("href")).toBe("/desk");
    expect(screen.queryByRole("menuitem", { name: "Desk" })).toBeNull();
    expect(screen.getByText("Sign out")).toBeTruthy();
  });

  it("puts Desk on the laptop bar for staff", () => {
    render(<HeaderNav overlay={false} user staff />);
    expect(screen.getByRole("link", { name: "Desk" }).getAttribute("href")).toBe("/desk");
  });
});
