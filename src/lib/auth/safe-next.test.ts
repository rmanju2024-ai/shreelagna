import { describe, expect, it } from "vitest";
import { safeNextPath } from "./safe-next";

describe("safeNextPath", () => {
  it("keeps an in-house path", () => {
    expect(safeNextPath("/app/profiles/abc")).toBe("/app/profiles/abc");
  });

  it("rejects an external redirect", () => {
    expect(safeNextPath("//evil.example")).toBe("/");
    expect(safeNextPath("https://evil.example")).toBe("/");
  });

  it("rejects login and auth callback loops", () => {
    expect(safeNextPath("/login")).toBe("/");
    expect(safeNextPath("/login?next=%2Fbrowse")).toBe("/");
    expect(safeNextPath("/auth/callback")).toBe("/");
    expect(safeNextPath("/app/profiles/abc", "/browse")).toBe("/app/profiles/abc");
  });
});
