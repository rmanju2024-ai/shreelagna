// @vitest-environment jsdom

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import RouteError from "./error";

describe("route error boundary", () => {
  it("rethrows Next navigation errors instead of showing the butterfly page", () => {
    const error = Object.assign(new Error("NEXT_REDIRECT"), { digest: "NEXT_REDIRECT;replace;/app/profiles/new;303;" });
    expect(() => render(<RouteError error={error} reset={() => undefined} />)).toThrow(/NEXT_REDIRECT/);
    expect(screen.queryByText(/Something fluttered off/i)).toBeNull();
  });

  it("shows the recovery UI for real render failures", () => {
    render(<RouteError error={new Error("boom")} reset={() => undefined} />);
    expect(screen.getByText(/Something fluttered off/i)).toBeTruthy();
    expect(screen.getByRole("button", { name: /Try again/i })).toBeTruthy();
  });
});
