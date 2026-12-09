// @vitest-environment jsdom

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { GuestCard } from "./home-guest-search";

describe("GuestCard", () => {
  it("shows the member first name and a Discover-style unlock tease", () => {
    const { container } = render(
      <GuestCard
        card={{
          id: "p1",
          name: "Ananya",
          kindLabel: "Bride",
          age: 34,
          city: "Mangaluru",
          state: "Karnataka",
          religion: "Hindu",
          community: null,
          photoUrl: null,
          photoHidden: true,
        }}
      />,
    );

    expect(screen.getByText("Ananya")).toBeTruthy();
    expect(screen.getByText("Bride")).toBeTruthy();
    expect(screen.getByText(/34 yrs · Mangaluru, Karnataka/i)).toBeTruthy();
    expect(screen.getByText("Hindu")).toBeTruthy();
    expect(screen.getByText(/Full story unlocks after a free sign-in/i)).toBeTruthy();
    expect(screen.getByRole("link", { name: /Meet Ananya/i })).toBeTruthy();
    expect(screen.queryByText(/Member · Bride/i)).toBeNull();
    expect(container.querySelector(".home-guest-card-inner")).toBeTruthy();
  });
});
