import { describe, expect, it } from "vitest";
import { isNextNavigationError } from "./navigation-error";

describe("isNextNavigationError", () => {
  it("detects Next redirect/notFound digests", () => {
    expect(isNextNavigationError({ digest: "NEXT_REDIRECT;replace;/app" })).toBe(true);
    expect(isNextNavigationError({ digest: "NEXT_NOT_FOUND" })).toBe(true);
  });

  it("ignores ordinary errors", () => {
    expect(isNextNavigationError(new Error("boom"))).toBe(false);
    expect(isNextNavigationError(null)).toBe(false);
    expect(isNextNavigationError(undefined)).toBe(false);
    expect(isNextNavigationError("NEXT_REDIRECT")).toBe(false);
    expect(isNextNavigationError({ digest: "OTHER" })).toBe(false);
    expect(isNextNavigationError({ digest: 12 })).toBe(false);
  });
});
