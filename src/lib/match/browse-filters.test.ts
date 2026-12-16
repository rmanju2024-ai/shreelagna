import { describe, expect, it } from "vitest";
import {
  browseFilterQuery,
  browseFiltersActive,
  browseFilterSummary,
  discoverApplyHref,
  discoverFiltersPayload,
  EMPTY_BROWSE_FILTERS,
  namedBrowseFilter,
  parseBrowseFilters,
  profileFitsBrowse,
  readSavedBrowseFilters,
} from "./browse-filters";

describe("browse filters", () => {
  const row = {
    date_of_birth: "1996-06-01",
    current_country: "India",
    current_state: "Karnataka",
    current_city: "Bengaluru",
    religion_name: "Hindu",
    community_name: "Iyer",
    diet: "Vegetarian",
    qualification: "B.E. / B.Tech",
    income_band: "₹15–20 lakh",
  };

  it("parses query params", () => {
    expect(parseBrowseFilters({ age_min: "25", city: " Bengaluru ", country: "India" })).toEqual({
      q: "",
      ageMin: 25,
      ageMax: null,
      kind: [],
      country: ["India"],
      state: [],
      city: ["Bengaluru"],
      religion: [],
      community: [],
      lifestyle: [],
      education: [],
      income: [],
      marital: [],
      sort: "",
    });
  });

  it("parses Marital and a valid sort, ignoring unknown sorts", () => {
    const parsed = parseBrowseFilters({ marital: "never_married|divorced", sort: "age_asc" });
    expect(parsed.marital).toEqual(["never_married", "divorced"]);
    expect(parsed.sort).toBe("age_asc");
    expect(parseBrowseFilters({ sort: "drop table" }).sort).toBe("");
    expect(browseFilterSummary(parsed)).toBe("Never married, Divorced");
  });

  it("parses a single Name or Profile ID find box", () => {
    expect(parseBrowseFilters({ q: "  priya  " }).q).toBe("priya");
    expect(parseBrowseFilters({ q: "mc-ka-f-00001" }).q).toBe("MC-KA-F-00001");
    expect(parseBrowseFilters({ q: "MC KA F 00001" }).q).toBe("MC-KA-F-00001");
    expect(browseFiltersActive(parseBrowseFilters({ q: "Priya" }))).toBe(true);
    expect(browseFilterSummary(parseBrowseFilters({ q: "Priya", city: "Bengaluru" }))).toBe("Priya, Bengaluru");
    expect(discoverFiltersPayload(parseBrowseFilters({ q: "Priya" }))).toEqual({
      ...EMPTY_BROWSE_FILTERS,
      q: "Priya",
    });
    expect(profileFitsBrowse({ ...row, subject_full_name: "Priya Sharma" }, parseBrowseFilters({ q: "priya" }))).toBe(true);
    expect(profileFitsBrowse({ ...row, subject_full_name: "Asha", member_code: "MC-KA-F-00001" }, parseBrowseFilters({ q: "MC-KA-F-00001" }))).toBe(true);
    expect(profileFitsBrowse({ ...row, subject_full_name: "Asha", member_code: "MC-KA-F-00002" }, parseBrowseFilters({ q: "MC-KA-F-00001" }))).toBe(false);
  });

  it("parses several choices", () => {
    expect(parseBrowseFilters({ religion: "Hindu|Jain", city: "Bengaluru,Mysuru" }).religion).toEqual(["Hindu", "Jain"]);
    expect(parseBrowseFilters({ city: "Bengaluru|Mysuru" }).city).toEqual(["Bengaluru", "Mysuru"]);
  });

  it("matches place, faith, lifestyle and income", () => {
    expect(profileFitsBrowse(row, parseBrowseFilters({ age_min: "25", age_max: "35" }))).toBe(true);
    expect(profileFitsBrowse(row, parseBrowseFilters({ country: "india", state: "Karnataka", city: "Bengaluru" }))).toBe(
      true,
    );
    expect(profileFitsBrowse(row, parseBrowseFilters({ city: "Mysuru" }))).toBe(false);
    expect(profileFitsBrowse(row, parseBrowseFilters({ city: "Mysuru|Bengaluru" }))).toBe(true);
    expect(profileFitsBrowse(row, parseBrowseFilters({ education: "MBA" }))).toBe(false);
    expect(profileFitsBrowse({ ...row, profile_type: "vadhu" }, parseBrowseFilters({ kind: "vara" }))).toBe(false);
    expect(profileFitsBrowse({ ...row, profile_type: "vadhu" }, parseBrowseFilters({ kind: "vadhu" }))).toBe(true);
    expect(profileFitsBrowse({ ...row, profile_type: "vara" }, parseBrowseFilters({}))).toBe(true);
    expect(
      profileFitsBrowse(
        row,
        parseBrowseFilters({ religion: "Hindu", community: "Iyer", lifestyle: "Vegetarian", income: "₹15–20 lakh" }),
      ),
    ).toBe(true);
    expect(profileFitsBrowse(row, parseBrowseFilters({ income: "More than ₹10 lakh" }))).toBe(true);
    expect(profileFitsBrowse(row, parseBrowseFilters({ income: "More than ₹15 lakh" }))).toBe(true);
    expect(profileFitsBrowse(row, parseBrowseFilters({ income: "More than ₹30 lakh" }))).toBe(false);
    expect(profileFitsBrowse(row, parseBrowseFilters({ income: "Greater than ₹10 lakh" }))).toBe(true);
  });

  it("summarizes active filters and sends {} when nothing is chosen", () => {
    expect(browseFilterSummary(EMPTY_BROWSE_FILTERS)).toBe("No filters");
    expect(discoverFiltersPayload(EMPTY_BROWSE_FILTERS)).toEqual({});
    expect(browseFilterSummary(parseBrowseFilters({ age_min: "25", age_max: "32", city: "Bengaluru" }))).toBe(
      "25–32 yrs, Bengaluru",
    );
    expect(browseFilterSummary({ ...EMPTY_BROWSE_FILTERS, education: ["A", "B", "C", "D", "E"] })).toBe("5 filters applied");
    expect(discoverFiltersPayload(parseBrowseFilters({ city: "Mysuru" }))).toEqual({
      ...EMPTY_BROWSE_FILTERS,
      city: ["Mysuru"],
    });
    expect(discoverApplyHref(EMPTY_BROWSE_FILTERS)).toBe("/browse?all=1&view=custom");
    expect(discoverApplyHref(parseBrowseFilters({ city: "Mysuru", age_min: "25" }))).toBe(
      "/browse?all=1&view=custom&age_min=25&city=Mysuru",
    );
  });

  it("names a custom filter and round-trips saved JSON", () => {
    const saved = namedBrowseFilter("  Bengaluru 25-32  ", parseBrowseFilters({ age_min: "25", age_max: "32", city: "Bengaluru" }));
    expect(saved?.name).toBe("Bengaluru 25-32");
    expect(browseFilterQuery(saved!)).toEqual({ age_min: "25", age_max: "32", city: "Bengaluru" });
    expect(namedBrowseFilter("Empty", parseBrowseFilters({}))).toBeNull();
    const list = readSavedBrowseFilters(JSON.stringify([saved]));
    expect(list).toHaveLength(1);
    expect(list[0].name).toBe("Bengaluru 25-32");
    expect(list[0].city).toEqual(["Bengaluru"]);
  });
});
