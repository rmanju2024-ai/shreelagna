// @vitest-environment jsdom

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { GuestCard } from "./home-guest-search";

describe("GuestCard", () => {
  it("shows Discover-style facts without stacked Locked badges", () => {
    const { container } = render(
      <GuestCard
        card={{
          id: "p1",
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

    expect(screen.getByText(/Member · Bride/i)).toBeTruthy();
    expect(screen.getByText(/34 yrs · Mangaluru, Karnataka/i)).toBeTruthy();
    expect(screen.getByText("Hindu")).toBeTruthy();
    expect(screen.getByText(/More details after sign in/i)).toBeTruthy();
    expect(screen.getByRole("link", { name: /Sign in to unlock/i })).toBeTruthy();
    expect(screen.queryByText(/^Locked$/i)).toBeNull();
    expect(screen.queryByText(/Education & work/i)).toBeNull();
    expect(container.querySelector(".home-guest-locks")).toBeNull();
    expect(container.querySelector(".home-guest-card-inner")).toBeTruthy();
  });
});

