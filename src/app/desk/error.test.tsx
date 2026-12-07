// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import DeskError from "./error";

afterEach(cleanup);

describe("Desk error boundary", () => {
  it("happy: Try again prefers Next 16 retry (refresh + clear)", () => {
    const retry = vi.fn();
    const reset = vi.fn();
    render(
      <DeskError error={Object.assign(new Error("boom"), { digest: "d1" })} reset={reset} retry={retry} />,
    );
    fireEvent.click(screen.getByRole("button", { name: /try again/i }));
    expect(retry).toHaveBeenCalledTimes(1);
    expect(reset).not.toHaveBeenCalled();
    expect(screen.getByRole("link", { name: /open queue/i }).getAttribute("href")).toBe("/desk/profiles");
  });

  it("unhappy: falls back to reset when retry is missing", () => {
    const reset = vi.fn();
    render(<DeskError error={new Error("offline")} reset={reset} />);
    fireEvent.click(screen.getByRole("button", { name: /try again/i }));
    expect(reset).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("alert").textContent).toMatch(/retry this view/i);
    expect(screen.getByRole("status").textContent).toMatch(/offline/i);
  });
});
