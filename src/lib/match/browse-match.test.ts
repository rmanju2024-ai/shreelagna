import { describe, expect, it } from "vitest";
import { browseRank, compareSmartEvidence, meetsCorePreferences, parseBrowseView, preferenceEvidence, smartPreferenceMatch } from "./browse-match";
import type { MatchSelf } from "@/lib/profile/match-compare";

const me: MatchSelf = {
  ageYears: 31,
  heightCm: 165,
  maritalStatus: "never_married",
  diet: "Vegetarian",
  motherTongue: "Kannada",
  religionName: "Hindu",
  communityName: "Iyer",
  currentCountry: "India",
  currentState: "Karnataka",
  currentCity: "Bengaluru",
  qualification: "B.E.",
  occupation: "Engineer",
  employedIn: "Private",
  incomeBand: "₹15 lakh to ₹20 lakh",
};

const them: MatchSelf = { ...me, ageYears: 28, currentCity: "Mysuru" };

const myPrefs = {
  pref_age_min: 24,
  pref_age_max: 36,
  pref_height_min: 150,
  pref_height_max: 180,
  pref_maritals: ["never_married"],
  pref_diets: ["Vegetarian"],
  pref_tongues: ["Kannada"],
  pref_religions: ["Hindu"],
  pref_communities: ["Iyer"],
  pref_countries: ["India"],
  pref_states: ["Karnataka"],
  pref_cities: ["Any city"],
  pref_educations: ["Any education"],
  pref_occupations: ["Any occupation"],
  pref_employed: ["Any employment"],
  pref_incomes: ["Any income"],
};

const kundali = {
  birth_time: "06:30",
  rashi: "Simha (Leo)",
  nakshatra: "Magha",
  gana: "Rakshas",
  yoni_animal: "Rat (Mushaka)",
  manglik: "No",
};

describe("browse match views", () => {
  it("defaults to smart picks and maps the old rows onto it", () => {
    expect(parseBrowseView(undefined)).toBe("smart");
    expect(parseBrowseView("fits")).toBe("smart");
    expect(parseBrowseView("prefers")).toBe("smart");
    expect(parseBrowseView("kundali")).toBe("new");
    expect(parseBrowseView("new")).toBe("new");
    expect(parseBrowseView("more")).toBe("smart");
    expect(parseBrowseView("nearby")).toBe("nearby");
    expect(parseBrowseView("community")).toBe("community");
    expect(parseBrowseView("custom")).toBe("custom");
  });

  it("does not count missing, unrestricted or horoscope preferences as matches", () => {
    expect(preferenceEvidence(myPrefs, them)).toEqual({ hit: 9, total: 9 });
    expect(smartPreferenceMatch({ pref_horoscope: "Must match" }, {}, me, them))
      .toMatchObject({ hit: 0, total: 0, percent: null, pass: false });
  });

  it("uses the legacy bag when a physical column is absent and ignores any choices case-insensitively", () => {
    expect(preferenceEvidence({
      pref_community_mode: '{"pref_tongues":["Kannada"]}',
      pref_cities: ["ANY CITY"],
      pref_employed: ["Any employment"],
      pref_age_min: 25,
    }, them)).toEqual({ hit: 1, total: 1 });
  });

  it("scores both directions against stated preferences and treats missing candidate values as misses", () => {
    const strong = smartPreferenceMatch(myPrefs, { pref_cities: ["Bengaluru"] }, me, them);
    const weak = smartPreferenceMatch(myPrefs, { pref_cities: ["Mysuru"] }, { ...me, currentCity: null }, them);
    expect(strong).toMatchObject({ hit: 10, total: 10, percent: 100, pass: true });
    expect(weak).toMatchObject({ hit: 9, total: 10, percent: 90, pass: true });
    expect(compareSmartEvidence(strong, weak)).toBeLessThan(0);
  });

  it("explains Smart picks using the viewer’s matching choices", () => {
    const mine = { pref_age_min: 25, pref_age_max: 35, pref_cities: ["Mysuru"] };
    const their = { pref_diets: ["Vegetarian"] };
    expect(smartPreferenceMatch(mine, their, me, them).label).toBe(
      "Fits your age range and location preferences · 3 of 3 stated preferences matched",
    );
    expect(smartPreferenceMatch({}, their, me, them).label).toBe("1 of 1 stated preference matched");
  });

  it("passes kundali at 18 or above", () => {
    const rank = browseRank("kundali", kundali, kundali, me, them);
    expect(rank.score).toBeGreaterThanOrEqual(18);
    expect(rank.pass).toBe(true);
    expect(rank.label).toMatch(/Kundali/);
  });

  it("does not score an unknown birth time or a missing chart on either side", () => {
    for (const partial of [{ ...kundali, birth_time: null }, { ...kundali, nakshatra: "Dont Know" }]) {
      expect(browseRank("kundali", kundali, partial, me, them)).toEqual({
        pass: false, score: null, label: "Kundali not available",
      });
      expect(browseRank("kundali", partial, kundali, me, them).score).toBeNull();
    }
  });

  it("can rank a chart with the readiness flag without receiving the birth time", () => {
    const chart = { ...kundali, birth_time: undefined };
    expect(browseRank("kundali", kundali, { ...chart, has_birth_time: true }, me, them).pass).toBe(true);
    expect(browseRank("kundali", kundali, { ...chart, has_birth_time: false }, me, them).score).toBeNull();
  });

  it("requires age, marital status and mother tongue to fit the owner for Kundali, Nearby and Community", () => {
    expect(meetsCorePreferences(myPrefs, them)).toBe(true);
    expect(meetsCorePreferences(myPrefs, { ...them, ageYears: 50 })).toBe(false);
    expect(meetsCorePreferences(myPrefs, { ...them, maritalStatus: "divorced" })).toBe(false);
    expect(meetsCorePreferences({ ...myPrefs, pref_tongues: ["Kannada"] }, { ...them, motherTongue: "Tamil" })).toBe(false);
    expect(meetsCorePreferences({}, { ...them, ageYears: 50 })).toBe(true);
  });
});
