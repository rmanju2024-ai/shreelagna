// @vitest-environment jsdom

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import AccountLoading from "./loading";

describe("Account hub loading", () => {
  it("shows a clear premium wait instead of a blank main", () => {
    render(<AccountLoading />);
    expect(screen.getByRole("status").textContent).toMatch(/Opening your hub/i);
    expect(screen.getByText(/membership details/i)).toBeTruthy();
  });
});
