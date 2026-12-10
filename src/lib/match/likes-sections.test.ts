import { describe, expect, it } from "vitest";
import {
  orderInterestSections,
  pickDefaultInterestSection,
  type SectionId,
} from "./likes-sections";

function counts(partial: Partial<Record<SectionId, number>>): Record<SectionId, number> {
  return {
    received: 0,
    sent: 0,
    accepted: 0,
    viewed: 0,
    visited: 0,
    history: 0,
    ...partial,
  };
}

describe("interest tab order", () => {
  it("keeps interest tabs first and puts filled ones ahead when any interest has data", () => {
    expect(orderInterestSections(counts({ accepted: 2, sent: 1, viewed: 9 }))).toEqual([
      "sent",
      "accepted",
      "received",
      "viewed",
      "visited",
      "history",
    ]);
  });

  it("promotes notice tabs first when received, sent, and accepted are empty", () => {
    expect(orderInterestSections(counts({ visited: 3, history: 1 }))).toEqual([
      "visited",
      "history",
      "viewed",
      "received",
      "sent",
      "accepted",
    ]);
  });

  it("opens on the first tab that has profiles", () => {
    expect(pickDefaultInterestSection(counts({ accepted: 2, viewed: 5 }))).toBe("accepted");
    expect(pickDefaultInterestSection(counts({ visited: 4 }))).toBe("visited");
    expect(pickDefaultInterestSection(counts({}), "history")).toBe("history");
    expect(pickDefaultInterestSection(counts({}))).toBe("viewed");
  });
});
