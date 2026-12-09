import { describe, expect, it } from "vitest";
import { blockReturnHref, withSafetyFlash } from "./block-return";

describe("blockReturnHref", () => {
  it("never returns to the blocked profile page", () => {
    expect(blockReturnHref("/browse/p1", "p1")).toBe("/browse");
    expect(blockReturnHref("/browse/p1?from=discover", "p1")).toBe("/browse");
    expect(blockReturnHref("/browse/p1/report", "p1")).toBe("/browse");
  });

  it("keeps Discover results and other safe in-app destinations", () => {
    expect(blockReturnHref("/browse/results?view=smart&page=2", "p1")).toBe(
      "/browse/results?view=smart&page=2",
    );
    expect(blockReturnHref("/browse", "p1")).toBe("/browse");
    expect(blockReturnHref("/app/shortlist", "p1")).toBe("/app/shortlist");
  });

  it("rejects off-site or unknown paths", () => {
    expect(blockReturnHref("//evil.example", "p1")).toBe("/browse");
    expect(blockReturnHref("https://evil.example/", "p1")).toBe("/browse");
    expect(blockReturnHref("/login", "p1")).toBe("/browse");
  });
});

describe("withSafetyFlash", () => {
  it("adds the safety flash query without dropping existing params", () => {
    expect(withSafetyFlash("/browse", "blocked")).toBe("/browse?safety=blocked");
    expect(withSafetyFlash("/browse/results?view=smart", "blocked")).toBe(
      "/browse/results?view=smart&safety=blocked",
    );
  });
});
