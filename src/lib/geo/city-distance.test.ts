import { describe, expect, it } from "vitest";
import { citiesWithinKm, isWithinKm, kmApart, nearbyLabel, sameCommunity } from "./city-distance";

describe("city distance", () => {
  it("treats the same city as 0 km", () => {
    expect(kmApart({ city: "Bengaluru" }, { city: "Bangalore" })).toBe(0);
    expect(isWithinKm({ city: "Bengaluru" }, { city: "Bengaluru" })).toBe(true);
    expect(nearbyLabel(0)).toBe("Same city");
  });

  it("keeps Hosur inside 100 km of Bengaluru and Mysuru outside", () => {
    const hosur = kmApart({ city: "Bengaluru" }, { city: "Hosur" });
    const mysuru = kmApart({ city: "Bengaluru" }, { city: "Mysuru" });
    expect(hosur).toBeGreaterThan(20);
    expect(hosur).toBeLessThan(50);
    expect(isWithinKm({ city: "Bengaluru" }, { city: "Hosur" })).toBe(true);
    expect(mysuru).toBeGreaterThan(100);
    expect(isWithinKm({ city: "Bengaluru" }, { city: "Mysuru" })).toBe(false);
  });

  it("does not guess when a town has no coordinates", () => {
    expect(kmApart({ city: "Bengaluru" }, { city: "A tiny unknown hamlet" })).toBeNull();
    expect(isWithinKm({ city: "Bengaluru" }, { city: "A tiny unknown hamlet" })).toBe(false);
  });

  it("lists exactly the cities kmApart treats as nearby, with aliases", () => {
    const list = citiesWithinKm("Bangalore");
    expect(list).toEqual(expect.arrayContaining(["bengaluru", "bangalore", "hosur", "Bangalore"]));
    expect(list).not.toContain("mysuru");
    for (const name of list) {
      const km = kmApart({ city: "Bangalore" }, { city: name });
      expect(km === null || km <= 100).toBe(true);
    }
    expect(citiesWithinKm("Tiny hamlet")).toEqual(["tiny hamlet", "Tiny hamlet"]);
    expect(citiesWithinKm("")).toEqual([]);
  });

  it("matches community names without case", () => {
    expect(sameCommunity("Iyer", "iyer")).toBe(true);
    expect(sameCommunity("Iyer", "Iyengar")).toBe(false);
    expect(sameCommunity("", "Iyer")).toBe(false);
  });
});

describe("india places table", () => {
  it("keeps every position inside India and every state valid", async () => {
    const { INDIA_PLACES } = await import("@/lib/geo/india-places");
    const { INDIAN_STATES } = await import("@/lib/profile/options");
    expect(INDIA_PLACES.length).toBeGreaterThan(800);
    for (const [name, state, lat, lng] of INDIA_PLACES) {
      expect(INDIAN_STATES as readonly string[], name).toContain(state);
      expect(lat, name).toBeGreaterThan(6);
      expect(lat, name).toBeLessThan(37.5);
      expect(lng, name).toBeGreaterThan(68);
      expect(lng, name).toBeLessThan(98);
    }
  });

  it("lists every town that has a position, in its state", async () => {
    const { INDIA_PLACES } = await import("@/lib/geo/india-places");
    const { CITIES_BY_STATE } = await import("@/lib/profile/cities-by-state");
    for (const [name, state] of INDIA_PLACES) {
      const list = (CITIES_BY_STATE as Record<string, readonly string[]>)[state];
      expect(list.map((city) => city.toLowerCase()), `${name}, ${state}`).toContain(name.toLowerCase());
    }
    expect(CITIES_BY_STATE.Delhi).toEqual(["Delhi", "New Delhi"]);
  });

  it("works out Nearby for smaller towns that used to have no position", () => {
    expect(kmApart({ city: "Madikeri" }, { city: "Mysuru" })).toBeLessThan(100);
    expect(isWithinKm({ city: "Channapatna" }, { city: "Bengaluru" })).toBe(true);
    expect(isWithinKm({ city: "Chittoor" }, { city: "Tirupati" })).toBe(true);
    expect(isWithinKm({ city: "Madikeri" }, { city: "Mumbai" })).toBe(false);
  });
});
