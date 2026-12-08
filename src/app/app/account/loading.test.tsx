// @vitest-environment jsdom

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import AccountLoading from "./loading";

describe("Account hub loading", () => {
  it("shows one premium wait instead of three skeleton panels", () => {
    const { container } = render(<AccountLoading />);
    expect(screen.getByRole("status").textContent).toMatch(/Opening your hub/i);
    expect(screen.getByText(/membership details/i)).toBeTruthy();
    expect(screen.queryByText(/My journey/i)).toBeNull();
    expect(screen.queryByText(/Privacy & safety/i)).toBeNull();
    expect(screen.queryByText(/Membership & help/i)).toBeNull();
    expect(container.querySelectorAll(".account-hub-panel")).toHaveLength(0);
    expect(container.querySelectorAll(".account-skel-row")).toHaveLength(0);
  });
});
