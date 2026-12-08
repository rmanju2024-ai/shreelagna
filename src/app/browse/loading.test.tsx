// @vitest-environment jsdom

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import BrowseLoading from "./loading";

describe("Discover loading", () => {
  it("shows a clear premium wait state instead of empty card frames", () => {
    const { container } = render(<BrowseLoading />);
    expect(screen.getByRole("status").textContent).toMatch(/Finding matches/i);
    expect(screen.getByText(/usually takes a moment/i)).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1, name: /Find your match/i })).toBeTruthy();
    expect(container.querySelectorAll(".sx-skel-card")).toHaveLength(0);
    expect(container.querySelector(".discover-loading-panel")).toBeTruthy();
  });
});
