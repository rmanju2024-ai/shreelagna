// @vitest-environment jsdom

import { createBrowserClient } from "@supabase/ssr";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createClient } from "@/lib/supabase/client";
import { HeaderNav } from "./site-nav";
import { InstallAppRoot } from "./install-app";

const navigation = vi.hoisted(() => ({ pathname: "/browse" }));
vi.mock("next/navigation", () => ({
  usePathname: () => navigation.pathname,
  useSearchParams: () => new URLSearchParams(),
}));

const auth = vi.hoisted(() => ({ signOut: vi.fn(), getSession: vi.fn() }));
vi.mock("@/lib/supabase/client", () => ({
  createClient: vi.fn(() => ({ auth })),
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
  sessionStorage.clear();
});

let mobileViewport: boolean;
beforeEach(() => {
  navigation.pathname = "/browse";
  mobileViewport = true;
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: mobileViewport && query.includes("max-width: 820px"),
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
    expect(help.getAttribute("href")).toBe("/app/help");
    expect(document.activeElement).toBe(help);
    fireEvent.keyDown(help, { key: "ArrowDown" });
    const signOut = screen.getByRole("menuitem", { name: "Sign out" });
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
    mobileViewport = false;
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

describe.each(["mobile member", "desktop staff"] as const)("%s sign out", (surface) => {
  it("stays visible until the session clears, then opens a fresh Home page", async () => {
    mobileViewport = surface === "mobile member";
    navigation.pathname = mobileViewport ? "/" : "/desk";
    const replace = vi.fn();
    vi.stubGlobal("location", { replace });
    sessionStorage.setItem("mc-quota-login:test", "1");
    let finish!: (result: { error: null }) => void;
    auth.signOut.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    render(<HeaderNav overlay={false} user staff={!mobileViewport} />);

    fireEvent.click(screen.getByRole("button", { name: /more/i }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Sign out" }));
    const pending = screen.getByRole("menuitem", { name: "Signing out…" });
    expect(pending.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(pending);
    expect(auth.signOut).toHaveBeenCalledTimes(1);
    expect(replace).not.toHaveBeenCalled();

    await act(async () => { finish({ error: null }); });
    expect(sessionStorage.getItem("mc-quota-login:test")).toBeNull();
    expect(replace).toHaveBeenCalledWith("/");
  });
});

it("keeps a failed sign out visible and lets the user retry", async () => {
  const replace = vi.fn();
  vi.stubGlobal("location", { replace });
  auth.signOut
    .mockRejectedValueOnce(new Error("network"))
    .mockResolvedValueOnce({ error: new Error("refresh failed") })
    .mockResolvedValueOnce({ error: null });
  auth.getSession.mockResolvedValue({ data: { session: {} }, error: null });
  render(<HeaderNav overlay={false} user staff={false} />);
  fireEvent.click(screen.getByRole("button", { name: /more/i }));

  fireEvent.click(screen.getByRole("menuitem", { name: "Sign out" }));
  expect((await screen.findByRole("alert")).textContent).toContain("Please try again");
  expect(replace).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("menuitem", { name: "Sign out" }));
  await screen.findByRole("alert");
  expect(replace).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole("menuitem", { name: "Sign out" }));
  await waitFor(() => expect(replace).toHaveBeenCalledWith("/"));
  expect(screen.queryByRole("alert")).toBeNull();
});

it("returns Home if Supabase reports a revocation error after clearing the browser session", async () => {
  const replace = vi.fn();
  vi.stubGlobal("location", { replace });
  auth.signOut.mockResolvedValue({ error: new Error("logout endpoint unavailable") });
  auth.getSession.mockResolvedValue({ data: { session: null }, error: null });
  render(<HeaderNav overlay={false} user staff={false} />);
  fireEvent.click(screen.getByRole("button", { name: /more/i }));
  fireEvent.click(screen.getByRole("menuitem", { name: "Sign out" }));
  await waitFor(() => expect(replace).toHaveBeenCalledWith("/"));
});

it("removes the real Supabase cookie chunks before navigating", async () => {
  const cookie = "logout-test-auth-token";
  const session = JSON.stringify({
    access_token: "test-access-token",
    refresh_token: "test-refresh-token",
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: { id: "test-user" },
  });
  document.cookie = `${cookie}.0=${encodeURIComponent(session.slice(0, 60))}; Path=/`;
  document.cookie = `${cookie}.1=${encodeURIComponent(session.slice(60))}; Path=/`;
  const fetchAuth = vi.fn(async () => new Response(null, { status: 204 }));
  vi.mocked(createClient).mockReturnValueOnce(createBrowserClient("https://logout-test.supabase.co", "test-key", {
    cookieOptions: { name: cookie },
    isSingleton: false,
    auth: { autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: fetchAuth },
  }));
  const replace = vi.fn(() => {
    expect(document.cookie).not.toContain(cookie);
  });
  vi.stubGlobal("location", { replace });
  render(<HeaderNav overlay={false} user staff={false} />);
  fireEvent.click(screen.getByRole("button", { name: /more/i }));
  fireEvent.click(screen.getByRole("menuitem", { name: "Sign out" }));

  await waitFor(() => expect(replace).toHaveBeenCalledWith("/"));
  expect(fetchAuth).toHaveBeenCalledWith(
    "https://logout-test.supabase.co/auth/v1/logout?scope=global",
    expect.objectContaining({ method: "POST" }),
  );
  expect(document.cookie).not.toContain(cookie);
});
