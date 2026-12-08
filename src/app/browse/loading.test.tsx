// @vitest-environment jsdom

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import BrowseLoading from "./loading";

describe("Discover loading", () => {
  it("shows one premium wait state without duplicate preparing copy", () => {
    const { container } = render(<BrowseLoading />);
    expect(screen.getByRole("status").textContent).toMatch(/Finding matches/i);
    expect(screen.getByText(/usually takes a moment/i)).toBeTruthy();
    expect(screen.queryByText(/Preparing profiles/i)).toBeNull();
    expect(screen.queryByRole("heading", { level: 1, name: /Find your match/i })).toBeNull();
    expect(container.querySelectorAll(".sx-skel-card")).toHaveLength(0);
    expect(container.querySelector(".discover-loading-panel")).toBeTruthy();
  });
});
