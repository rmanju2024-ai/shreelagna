// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NavigationFeedback } from "./navigation-feedback";

const nav = vi.hoisted(() => ({
  pathname: "/",
  search: "",
}));

vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.search),
}));

afterEach(() => {
  cleanup();
  nav.pathname = "/";
  nav.search = "";
  sessionStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("NavigationFeedback", () => {
  it("does not cover the brand with a Loading chip while a link is opening", () => {
    render(
      <>
        <NavigationFeedback />
        <a href="/browse">Discover</a>
      </>,
    );

    const link = screen.getByRole("link", { name: "Discover" });
    link.addEventListener("click", (event) => event.preventDefault());
    fireEvent.click(link, { button: 0 });

    expect(screen.queryByText("Loading")).toBeNull();
    expect(screen.getByRole("status", { name: "Loading" }).className).toContain("is-loading");
  });

  it("shows progress for profile Switch forms that stay on the same path", () => {
    render(
      <>
        <NavigationFeedback />
        <form
          data-nav-progress=""
          onSubmit={(event) => event.preventDefault()}
        >
          <button type="submit">Switch</button>
        </form>
      </>,
    );

    fireEvent.submit(screen.getByRole("button", { name: "Switch" }).closest("form")!);
    expect(screen.getByRole("status", { name: "Loading" }).className).toContain("is-loading");
  });

  it("does not yank Discover to the top when a profile peek opens", () => {
    nav.pathname = "/browse";
    sessionStorage.setItem("sl-discover-scroll", "1400");
    const scrollTo = vi.fn();
    vi.stubGlobal("scrollTo", scrollTo);
    let frames = 0;
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      frames += 1;
      if (frames > 2) return 1;
      cb(performance.now() + frames * 40);
      return frames;
    });
    const { rerender } = render(<NavigationFeedback />);
    scrollTo.mockClear();
    nav.pathname = "/browse/profile-1";
    rerender(<NavigationFeedback />);
    // May pin to remembered Y, but must never use the normal nav reset to 0.
    expect(scrollTo.mock.calls.some((call) => call[0] === 0 && call[1] === 0)).toBe(false);
  });

  it("restores Discover scroll when a profile peek closes", () => {
    sessionStorage.setItem("sl-discover-scroll", "960");
    nav.pathname = "/browse/profile-1";
    const scrollTo = vi.fn();
    vi.stubGlobal("scrollTo", scrollTo);
    let frames = 0;
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      frames += 1;
      if (frames > 2) return 1;
      cb(performance.now() + frames * 40);
      return frames;
    });
    const { rerender } = render(<NavigationFeedback />);
    scrollTo.mockClear();
    nav.pathname = "/browse";
    rerender(<NavigationFeedback />);
    expect(scrollTo).toHaveBeenCalledWith(0, 960);
  });

  it("does not overwrite a remembered deep scroll with zero when a peek opens", () => {
    sessionStorage.setItem("sl-discover-scroll", "1400");
    nav.pathname = "/browse";
    vi.spyOn(window, "scrollY", "get").mockReturnValue(0);
    let frames = 0;
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      frames += 1;
      if (frames > 2) return 1;
      cb(performance.now() + frames * 40);
      return frames;
    });
    const { rerender } = render(<NavigationFeedback />);
    nav.pathname = "/browse/profile-1";
    rerender(<NavigationFeedback />);
    expect(sessionStorage.getItem("sl-discover-scroll")).toBe("1400");
  });
});
