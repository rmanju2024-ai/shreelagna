import { describe, expect, it } from "vitest";
import { kundaliScore, kundaliUnavailableLabel } from "./kundali";

describe("kundali score", () => {
  it("scores a complete pair out of 36", () => {
    const score = kundaliScore(
      {
        rashi: "Simha (Leo)",
        nakshatra: "Magha",
        gana: "Rakshas",
        yoni: "Rat (Mushaka)",
        manglik: "No",
      },
      {
        rashi: "Simha (Leo)",
        nakshatra: "Magha",
        gana: "Rakshas",
        yoni: "Rat (Mushaka)",
        manglik: "No",
      },
    );
    expect(score.max).toBe(36);
    expect(score.total).toBeGreaterThanOrEqual(24);
    expect(score.label).toBe("Favourable");
    expect(score.summary).toMatch(/favourable/i);
    expect(score.parts.every((part) => part.note)).toBe(true);
  });

  it("drops points when mangalik differs", () => {
    const same = kundaliScore({ manglik: "No" }, { manglik: "No" });
    const mixed = kundaliScore({ manglik: "Yes" }, { manglik: "No" });
    expect(same.parts.find((p) => p.k === "Mangalik")?.score).toBe(8);
    expect(mixed.parts.find((p) => p.k === "Mangalik")?.score).toBe(2);
  });

  it("explains that date of birth alone is not enough for Kundali", () => {
    const onlyDob = { date_of_birth: "1998-01-01" };
    expect(kundaliUnavailableLabel(onlyDob, onlyDob)).toMatch(/birth time, Rashi/i);
  });
});
