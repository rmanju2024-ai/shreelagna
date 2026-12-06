import { describe, expect, it } from "vitest";
import { browseSectionHref, browseSectionHrefWithSearch } from "./dismiss";

describe("browseSectionHrefWithSearch", () => {
  it("keeps page and view when results soft-nav is intercepted", () => {
    expect(browseSectionHref("results")).toBe("/browse/results");
    expect(
      browseSectionHrefWithSearch("results", { view: "smart", page: "2" }),
    ).toBe("/browse/results?view=smart&page=2");
    expect(
      browseSectionHrefWithSearch("filter", { age_min: "25" }),
    ).toBe("/browse/filter?age_min=25");
  });

  it("ignores search params for ordinary profile ids", () => {
    expect(browseSectionHrefWithSearch("abc-profile", { page: "2" })).toBeNull();
  });
});
