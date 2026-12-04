import { describe, expect, it } from "vitest";
import { hiddenFromViewer } from "./hide-from";

describe("hide from community or city", () => {
  it("hides a viewer in a chosen community or city", () => {
    const profile = {
      hide_from_communities: ["Brahmin", "Lingayat"],
      hide_from_cities: ["Bengaluru"],
    };
    expect(hiddenFromViewer(profile, { community: "Lingayat", city: "Mysuru" })).toBe(true);
    expect(hiddenFromViewer(profile, { community: "Sahu", city: "bengaluru" })).toBe(true);
    expect(hiddenFromViewer(profile, { community: "Sahu", city: "Vijayapura" })).toBe(false);
  });

  it("stays visible when nothing is chosen", () => {
    expect(hiddenFromViewer({}, { community: "Sahu", city: "Vijayapura" })).toBe(false);
  });
});
