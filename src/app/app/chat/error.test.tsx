// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import ChatError from "./error";

afterEach(cleanup);

describe("Inbox error boundary", () => {
  it("rethrows Next navigation errors instead of showing recovery UI", () => {
    const error = Object.assign(new Error("NEXT_REDIRECT"), {
      digest: "NEXT_REDIRECT;replace;/login;303;",
    });
    expect(() => render(<ChatError error={error} reset={() => undefined} />)).toThrow(/NEXT_REDIRECT/);
    expect(screen.queryByText(/Inbox needs a moment/i)).toBeNull();
  });

  it("lets members retry or return Home after a real failure", () => {
    const reset = vi.fn();
    render(<ChatError error={new Error("boom")} reset={reset} />);
    expect(screen.getByRole("alert").textContent).toMatch(/messages are safe/i);
    fireEvent.click(screen.getByRole("button", { name: /Try again/i }));
    expect(reset).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("link", { name: /Go to Home/i }).getAttribute("href")).toBe("/app");
  });
});
