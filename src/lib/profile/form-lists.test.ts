import { describe, expect, it } from "vitest";
import { pinIndiaFirst, preferThenList } from "./form-lists";
import { enrichFormLists, listsFromSeed } from "./form-lists-seed";

describe("pin India first", () => {
  it("puts India under Any country, then the rest A to Z", () => {
    expect(pinIndiaFirst(["Zambia", "India", "Afghanistan", "Any country"])).toEqual([
      "Any country",
      "India",
      "Afghanistan",
      "Zambia",
    ]);
  });

  it("alphabetizes lists without India", () => {
    expect(pinIndiaFirst(["Karnataka", "Goa"])).toEqual(["Goa", "Karnataka"]);
  });

  it("ignores empty or non-string pins instead of throwing", () => {
    expect(preferThenList(["Goa", "Karnataka"], [undefined as unknown as string, 0 as unknown as string, "Goa"])).toEqual([
      "Goa",
      "Karnataka",
    ]);
  });
});

describe("profile values first", () => {
  it("keeps India, then the profile country, then the rest", () => {
    expect(preferThenList(["Zambia", "India", "Afghanistan", "United States"], ["United States"])).toEqual([
      "India",
      "United States",
      "Afghanistan",
      "Zambia",
    ]);
  });

  it("pins the profile state and city without dropping others", () => {
    expect(preferThenList(["Tamil Nadu", "Goa", "Karnataka"], ["Karnataka"])).toEqual([
      "Karnataka",
      "Goa",
      "Tamil Nadu",
    ]);
    expect(preferThenList(["Mysuru", "Bengaluru", "Hubballi"], ["Bengaluru"]).slice(0, 2)).toEqual([
      "Bengaluru",
      "Hubballi",
    ]);
  });
});

describe("form lists", () => {
  it("lists occupations A to Z", () => {
    const lists = enrichFormLists(listsFromSeed());
    const sorted = [...lists.occupations].sort((a, b) =>
      a.localeCompare(b, "en", { sensitivity: "base" }),
    );
    expect(lists.occupations).toEqual(sorted);
  });

  it("lists other named catalogs A to Z", () => {
    const lists = enrichFormLists(listsFromSeed());
    const alpha = (values: string[]) =>
      [...values].sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" }));
    expect(lists.employedIn).toEqual(alpha(lists.employedIn));
    expect(lists.tongues).toEqual(alpha(lists.tongues));
    expect(lists.diets).toEqual(alpha(lists.diets));
    expect(lists.hobbies).toEqual(alpha(lists.hobbies));
    expect(lists.residency).toEqual(alpha(lists.residency));
    expect(lists.countries[0]).toBe("India");
    expect(lists.countries.slice(1)).toEqual(alpha(lists.countries.slice(1)));
    expect(lists.hopeCountries.slice(0, 2)).toEqual(["Any country", "India"]);
    expect(lists.yoniAnimals.slice(0, 2)).toEqual(["Not applicable", "Don't know"]);
    expect(lists.yoniAnimals.slice(2)).toEqual(alpha(lists.yoniAnimals.slice(2)));
    expect(lists.gotras.slice(0, 2)).toEqual(["Not applicable", "Don't know"]);
    expect(lists.gotras.slice(2)).toEqual(alpha(lists.gotras.slice(2)));
  });

  it("lists cities only: a district that is not a town is left out, and no name repeats", () => {
    const lists = enrichFormLists(listsFromSeed());
    const karnataka = lists.cities.filter((row) => row.state === "Karnataka").map((row) => row.name);
    expect(karnataka).toContain("Mysuru");
    expect(karnataka).toContain("Madikeri");
    expect(karnataka).not.toContain("Kodagu");
    expect(karnataka).not.toContain("Dakshina Kannada");
    const goa = lists.cities.filter((row) => row.state === "Goa").map((row) => row.name);
    expect(goa).not.toContain("North Goa");
    expect(goa).not.toContain("South Goa");
    const keys = lists.cities.map((row) => `${row.state}|${row.name.toLowerCase()}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("lets the list in code decide for every Indian state, and the database add only other places", () => {
    const loaded = listsFromSeed();
    loaded.cities = [
      ...loaded.cities,
      { state: "Delhi", name: "Saket" },
      { state: "Bihar", name: "Ara" },
      { state: "Other", name: "Singapore" },
    ];
    const lists = enrichFormLists(loaded);
    const names = (state: string) => lists.cities.filter((row) => row.state === state).map((row) => row.name);
    expect(names("Delhi")).toEqual(["Delhi", "New Delhi"]);
    expect(names("Bihar")).not.toContain("Ara");
    expect(names("Bihar")).toContain("Arrah");
    expect(names("Other")).toEqual(["Singapore"]);
  });

  it("keeps seed catalogs for every registration list", () => {
    const seed = listsFromSeed();
    expect(seed.countries).toContain("India");
    expect(seed.gotras[0]).toBe("Not applicable");
    expect(seed.gotras[1]).toBe("Don't know");
    expect(seed.yoniAnimals).toHaveLength(14);
    expect(seed.hopeIncomes.length).toBeGreaterThan(5);
    expect(seed.bloodGroups).toContain("O+");
    expect(seed.occupations).toContain("Accountant");
    expect(seed.occupations).toContain("Other profession");
    expect(seed.employedIn).toContain("Family business");
    const lists = enrichFormLists(seed);
    expect(lists.nakshatraPadas.slice(0, 2)).toEqual(["Not applicable", "Don't know"]);
    expect(lists.rashis.slice(0, 2)).toEqual(["Not applicable", "Don't know"]);
    expect(lists.ganas.slice(0, 2)).toEqual(["Not applicable", "Don't know"]);
    expect(lists.yoniAnimals.slice(0, 2)).toEqual(["Not applicable", "Don't know"]);
  });

  it("uses loaded catalogs instead of seed when present", () => {
    const lists = enrichFormLists({
      ...listsFromSeed(),
      occupations: ["Pilot"],
      countries: ["India", "Nepal"],
    });
    expect(lists.occupations).toEqual(["Pilot"]);
    expect(lists.countries).toEqual(["India", "Nepal"]);
  });
});
