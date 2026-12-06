import { describe, expect, it } from "vitest";
import {
  expandStoredChange,
  normalizeChangeValue,
  presentField,
  profileFieldChanges,
} from "./change-log";
import { packHopeBag } from "./multi-values";

describe("profile change log — financials + noise", () => {
  describe("happy path", () => {
    it("records a real annual income change with a clear label", () => {
      expect(
        profileFieldChanges(
          { income_band: "₹5–7 lakh" },
          { income_band: "₹10–15 lakh" },
        ),
      ).toEqual([
        {
          field: "Annual income",
          from: "₹5–7 lakh",
          to: "₹10–15 lakh",
        },
      ]);
    });

    it("records family financial status under the member-facing name", () => {
      expect(presentField("family_status")).toBe("Family financial status");
      expect(
        profileFieldChanges(
          { family_status: "Middle class" },
          { family_status: "Upper middle class" },
        ),
      ).toEqual([
        {
          field: "Family financial status",
          from: "Middle class",
          to: "Upper middle class",
        },
      ]);
    });

    it("records preferred annual income once (list column, not bag duplicate)", () => {
      const before = {
        pref_incomes: ["Any income"],
        pref_community_mode: packHopeBag({ pref_incomes: ["Any income"] }),
      };
      const after = {
        pref_incomes: ["₹10–15 lakh", "₹15–20 lakh"],
        pref_community_mode: packHopeBag({ pref_incomes: ["₹10–15 lakh", "₹15–20 lakh"] }),
      };
      const rows = profileFieldChanges(before, after);
      expect(rows.filter((row) => /income/i.test(row.field))).toEqual([
        {
          field: "Preferred annual income",
          from: "Any income",
          to: "₹10–15 lakh, ₹15–20 lakh",
        },
      ]);
    });
  });

  describe("unhappy path — no unnecessary / duplicate rows", () => {
    it("ignores null vs empty vs blank list noise on financial fields", () => {
      expect(profileFieldChanges({ income_band: null }, { income_band: "" })).toEqual([]);
      expect(profileFieldChanges({ income_band: "" }, { income_band: null })).toEqual([]);
      expect(profileFieldChanges({ pref_incomes: null }, { pref_incomes: [] })).toEqual([]);
      expect(profileFieldChanges({ pref_incomes: [] }, { pref_incomes: ["Any income"] })).toEqual([
        {
          field: "Preferred annual income",
          from: "—",
          to: "Any income",
        },
      ]);
      // Same incomes in different order is not a change.
      expect(
        profileFieldChanges(
          { pref_incomes: ["₹15–20 lakh", "₹10–15 lakh"] },
          { pref_incomes: ["₹10–15 lakh", "₹15–20 lakh"] },
        ),
      ).toEqual([]);
    });

    it("does not double-log legacy joined strings when list columns are present", () => {
      const rows = profileFieldChanges(
        {
          pref_education: "Graduate",
          pref_educations: ["Graduate"],
          pref_country: "India",
          pref_countries: ["India"],
          pref_incomes: ["Any income"],
        },
        {
          pref_education: "Graduate, Postgraduate",
          pref_educations: ["Graduate", "Postgraduate"],
          pref_country: "India, USA",
          pref_countries: ["India", "USA"],
          pref_incomes: ["₹10–15 lakh"],
        },
      );
      const fields = rows.map((row) => row.field);
      expect(fields.filter((name) => name === "Preferred education")).toHaveLength(1);
      expect(fields.filter((name) => name === "Preferred country")).toHaveLength(1);
      expect(fields.filter((name) => name === "Preferred annual income")).toHaveLength(1);
      expect(fields).not.toContain("pref education");
    });

    it("skips privacy / notify toggles that are not field history", () => {
      expect(
        profileFieldChanges(
          { notify_profile_views: true, hide_last_seen: false },
          { notify_profile_views: false, hide_last_seen: true },
        ),
      ).toEqual([]);
    });

    it("expands an old preference bag without Empty→Empty noise", () => {
      const before = packHopeBag({ pref_incomes: ["Any income"], pref_diets: ["Vegetarian"] });
      const after = packHopeBag({ pref_incomes: ["₹10–15 lakh"], pref_diets: ["Vegetarian"] });
      const rows = expandStoredChange("Preferred community mode", before, after);
      expect(rows).toEqual([
        {
          field: "Preferred annual income",
          from: "Any income",
          to: "₹10–15 lakh",
        },
      ]);
      expect(expandStoredChange("Annual income", "₹5–7 lakh", "₹5–7 lakh")).toEqual([]);
      expect(normalizeChangeValue(null)).toBe("—");
      expect(normalizeChangeValue(["b", "a"])).toBe("a, b");
    });
  });
});
