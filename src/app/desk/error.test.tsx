// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import DeskError from "./error";

afterEach(cleanup);

describe("Desk error boundary", () => {
  it("happy: Try again calls Next.js reset", () => {
    const reset = vi.fn();
    render(<DeskError error={Object.assign(new Error("boom"), { digest: "d1" })} reset={reset} />);
    fireEvent.click(screen.getByRole("button", { name: /try again/i }));
    expect(reset).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("link", { name: /open queue/i }).getAttribute("href")).toBe("/desk/profiles");
  });

  it("unhappy: still explains the failure when reset is unused", () => {
    render(<DeskError error={new Error("offline")} reset={() => {}} />);
    expect(screen.getByRole("alert").textContent).toMatch(/retry this view/i);
  });
});
