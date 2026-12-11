// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ActingAsBarClient } from "./acting-as-bar";

const nav = vi.hoisted(() => ({
  pathname: "/browse",
  search: "",
}));

vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.search),
  useRouter: () => ({ prefetch: vi.fn(), push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("@/app/app/profiles/actions", () => ({
  setActiveProfile: vi.fn(() => new Promise(() => {})),
}));

afterEach(() => {
  cleanup();
  nav.pathname = "/browse";
  nav.search = "";
});

const active = {
  id: "a",
  name: "Krishna",
  kind: "Bride",
  code: "MC-IN-F-36957",
};

const others = [
  { id: "b", name: "Arjun", kind: "Groom", code: "MC-IN-M-1" },
];

describe("ActingAsBarClient", () => {
  it("names the working profile on Discover and opens Switch choices", async () => {
    render(<ActingAsBarClient active={active} others={others} />);
    expect(screen.getByText("Acting as")).toBeTruthy();
    expect(screen.getByText(/Krishna/)).toBeTruthy();
    expect(screen.getByText(/Bride/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Switch" }));
    const menu = await screen.findByRole("listbox", { name: "Switch profile" });
    expect(menu.className).toContain("is-anchored");
    expect(menu.className).not.toContain("is-sheet");
    expect((menu as HTMLElement).style.top).not.toBe("");
    expect(screen.getByRole("button", { name: /Arjun/ })).toBeTruthy();
    expect(screen.getByRole("link", { name: /Manage on Home/ }).getAttribute("href")).toBe("/?pick=1");
  });

  it("opens the switch menu from the profile name too", async () => {
    render(<ActingAsBarClient active={active} others={others} />);
    fireEvent.click(screen.getByRole("button", { name: /Krishna/ }));
    expect(await screen.findByText("Switch profile")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Arjun/ })).toBeTruthy();
  });

  it("stays hidden on Home so multi-profile pick is not duplicated", () => {
    nav.pathname = "/";
    const { container } = render(<ActingAsBarClient active={active} others={others} />);
    expect(container.querySelector(".acting-as-bar")).toBeNull();
  });

  it("keeps the current Discover path when switching and shows progress", async () => {
    nav.pathname = "/browse";
    nav.search = "view=smart";
    render(<ActingAsBarClient active={active} others={others} />);
    fireEvent.click(screen.getByRole("button", { name: "Switch" }));
    const option = await screen.findByRole("button", { name: /Arjun/ });
    expect(option.getAttribute("form")).toMatch(/acting-as-/);
    const form = document.getElementById(option.getAttribute("form")!);
    expect(form?.querySelector<HTMLInputElement>('input[name="next"]')?.value).toBe(
      "/browse?view=smart",
    );
    expect(form?.querySelector<HTMLInputElement>('input[name="id"]')?.value).toBe("b");
    fireEvent.submit(form!);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Switching…" })).toBeTruthy();
    });
    expect(screen.getAllByText(/Switching to Arjun/).length).toBeGreaterThan(0);
  });

  it("returns to the Inbox list after Switch from a thread so the other profile does not 404", async () => {
    nav.pathname = "/app/chat/thread-owned-by-krishna";
    render(<ActingAsBarClient active={active} others={others} />);
    fireEvent.click(screen.getByRole("button", { name: "Switch" }));
    const option = await screen.findByRole("button", { name: /Arjun/ });
    const form = document.getElementById(option.getAttribute("form")!);
    expect(form?.querySelector<HTMLInputElement>('input[name="next"]')?.value).toBe("/app/chat");
  });
});
