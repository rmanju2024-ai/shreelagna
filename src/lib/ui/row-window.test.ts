import { describe, expect, it } from "vitest";
import { DISCOVER_ROW_WINDOW, discoverRowStart } from "./row-window";

describe("discoverRowStart", () => {
  it("slides within the visible window", () => {
    expect(DISCOVER_ROW_WINDOW).toBe(4);
    expect(discoverRowStart(0, 1, 11)).toBe(1);
    expect(discoverRowStart(6, 1, 11)).toBe(7);
    expect(discoverRowStart(7, 1, 11)).toBe(7);
    expect(discoverRowStart(1, -1, 11)).toBe(0);
    expect(discoverRowStart(0, -1, 11)).toBe(0);
  });
});
