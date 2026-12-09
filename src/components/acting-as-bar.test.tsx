// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ActingAsBarClient } from "./acting-as-bar";

const nav = vi.hoisted(() => ({
  pathname: "/browse",
  search: "",
}));

vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.search),
}));

vi.mock("@/app/app/profiles/actions", () => ({
  setActiveProfile: vi.fn(),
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
  it("names the working profile on Discover and opens Switch choices", () => {
    render(<ActingAsBarClient active={active} others={others} />);
    expect(screen.getByText("Acting as")).toBeTruthy();
    expect(screen.getByText(/Krishna/)).toBeTruthy();
    expect(screen.getByText(/Bride/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Switch" }));
    expect(screen.getByRole("button", { name: /Arjun/ })).toBeTruthy();
    expect(screen.getByRole("link", { name: /Manage on Home/ }).getAttribute("href")).toBe("/?pick=1");
  });

  it("stays hidden on Home so multi-profile pick is not duplicated", () => {
    nav.pathname = "/";
    const { container } = render(<ActingAsBarClient active={active} others={others} />);
    expect(container.querySelector(".acting-as-bar")).toBeNull();
  });

  it("keeps the current Discover path when switching", () => {
    nav.pathname = "/browse";
    nav.search = "view=smart";
    render(<ActingAsBarClient active={active} others={others} />);
    fireEvent.click(screen.getByRole("button", { name: "Switch" }));
    const form = screen.getByRole("button", { name: /Arjun/ }).closest("form");
    expect(form?.querySelector<HTMLInputElement>('input[name="next"]')?.value).toBe("/browse?view=smart");
  });
});
