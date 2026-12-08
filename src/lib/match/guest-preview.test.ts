import { describe, expect, it } from "vitest";
import { guestPreviewActive, parseGuestPreviewQuery } from "./guest-preview";

describe("guest preview search", () => {
  it("parses looking-for and age without accepting junk", () => {
    expect(parseGuestPreviewQuery({
      looking: "vadhu",
      age_min: "24",
      age_max: "32",
      state: "Karnataka",
      city: "Mysuru",
      religion: "Hindu",
    })).toEqual({
      looking: "vadhu",
      ageMin: 24,
      ageMax: 32,
      state: "Karnataka",
      city: "Mysuru",
      religion: "Hindu",
    });
    expect(parseGuestPreviewQuery({ looking: "bride", age_min: "9" }).looking).toBeNull();
    expect(parseGuestPreviewQuery({ looking: "vara", age_min: "9" }).ageMin).toBeNull();
  });

  it("needs a looking-for choice before search runs", () => {
    expect(guestPreviewActive(parseGuestPreviewQuery({ state: "Karnataka" }))).toBe(false);
    expect(guestPreviewActive(parseGuestPreviewQuery({ looking: "vara" }))).toBe(true);
  });
});
