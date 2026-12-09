// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ActingAsBarClient } from "./acting-as-bar";
import { setActiveProfile } from "@/app/app/profiles/actions";

const nav = vi.hoisted(() => ({
  pathname: "/browse",
  search: "",
}));

vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.search),
}));

vi.mock("@/app/app/profiles/actions", () => ({
  setActiveProfile: vi.fn(() => new Promise(() => {})),
}));

afterEach(() => {
  cleanup();
  nav.pathname = "/browse";
  nav.search = "";
  vi.mocked(setActiveProfile).mockClear();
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

  it("keeps the current Discover path when switching and shows progress", async () => {
    nav.pathname = "/browse";
    nav.search = "view=smart";
    render(<ActingAsBarClient active={active} others={others} />);
    fireEvent.click(screen.getByRole("button", { name: "Switch" }));
    fireEvent.click(screen.getByRole("button", { name: /Arjun/ }));

    await waitFor(() => {
      expect(vi.mocked(setActiveProfile)).toHaveBeenCalled();
    });
    const fd = vi.mocked(setActiveProfile).mock.calls[0][0] as FormData;
    expect(fd.get("id")).toBe("b");
    expect(fd.get("next")).toBe("/browse?view=smart");
    expect(screen.getByRole("button", { name: "Switching…" })).toBeTruthy();
    expect(screen.getAllByText(/Switching to Arjun/).length).toBeGreaterThan(0);
  });
});
