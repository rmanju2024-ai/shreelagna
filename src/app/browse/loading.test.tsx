// @vitest-environment jsdom

import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import BrowseLoading, { BrowseLoadingPanel } from "./loading";

afterEach(() => cleanup());

describe("Discover loading", () => {
  it("keeps a quiet thin shell without the Opening Discover popup", () => {
    const { container } = render(<BrowseLoadingPanel />);
    expect(screen.getByRole("heading", { level: 1, name: "Discover" })).toBeTruthy();
    expect(screen.queryByText(/usually quick/i)).toBeNull();
    expect(screen.queryByText(/Opening Discover/i)).toBeNull();
    expect(screen.queryByText(/Preparing profiles/i)).toBeNull();
    expect(container.querySelector(".discover-loading-panel")).toBeNull();
    expect(container.querySelector(".sx-hero.is-thin")).toBeTruthy();
  });

  it("route loading wraps the same quiet shell in the page shell", () => {
    const { container } = render(<BrowseLoading />);
    expect(container.querySelector("main .sx-hero.is-thin")).toBeTruthy();
    expect(within(container).getByRole("heading", { level: 1, name: "Discover" })).toBeTruthy();
    expect(within(container).queryByText(/usually quick/i)).toBeNull();
  });
});
