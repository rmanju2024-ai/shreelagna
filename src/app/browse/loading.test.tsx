// @vitest-environment jsdom

import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import BrowseLoading, { BrowseLoadingPanel } from "./loading";

afterEach(() => cleanup());

describe("Discover loading", () => {
  it("shows one premium wait panel without duplicate preparing copy", () => {
    const { container } = render(<BrowseLoadingPanel />);
    expect(screen.getByRole("status").textContent).toMatch(/Finding matches/i);
    expect(screen.getByText(/usually takes a moment/i)).toBeTruthy();
    expect(screen.queryByText(/Preparing profiles/i)).toBeNull();
    expect(screen.queryByRole("heading", { level: 1, name: /Find your match/i })).toBeNull();
    expect(container.querySelectorAll(".sx-skel-card")).toHaveLength(0);
    expect(container.querySelector(".discover-loading-panel")).toBeTruthy();
  });

  it("route loading wraps the same panel in the page shell", () => {
    const { container } = render(<BrowseLoading />);
    expect(container.querySelector("main .discover-loading-panel")).toBeTruthy();
    expect(within(container).getByRole("status").textContent).toMatch(/Finding matches/i);
  });
});
