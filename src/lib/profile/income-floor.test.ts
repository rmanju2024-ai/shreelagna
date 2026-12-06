import { describe, expect, it } from "vitest";
import {
  incomeAmountLakh,
  incomeFitsBrowseFilter,
  incomeFitsHope,
  normalizeHopeIncomeLabel,
} from "./income-floor";

describe("income floors", () => {
  it("happy: more-than filters include matching bands", () => {
    expect(incomeAmountLakh("₹15–20 lakh")).toBe(20);
    expect(incomeFitsBrowseFilter("₹15–20 lakh", ["More than ₹10 lakh"])).toBe(true);
    expect(incomeFitsBrowseFilter("₹15–20 lakh", ["More than ₹15 lakh"])).toBe(true);
    expect(incomeFitsHope("₹15–20 lakh", ["More than ₹10 lakh"], "Any income")).toBe(true);
    expect(normalizeHopeIncomeLabel("Greater than ₹15 lakh")).toBe("More than ₹15 lakh");
  });

  it("unhappy: too-high floors and empty bands do not match", () => {
    expect(incomeFitsBrowseFilter("₹15–20 lakh", ["More than ₹30 lakh"])).toBe(false);
    expect(incomeFitsBrowseFilter("Student / not earning", ["More than ₹5 lakh"])).toBe(false);
    expect(incomeFitsBrowseFilter(null, ["More than ₹5 lakh"])).toBe(false);
    expect(incomeFitsHope("₹5–10 lakh", ["More than ₹15 lakh"], "Any income")).toBe(false);
    expect(incomeFitsHope("₹5–10 lakh", ["Any income"], "Any income")).toBe(true);
  });
});
