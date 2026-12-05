import { describe, expect, it } from "vitest";
import { planHeaderMarks } from "./account-plan";

describe("account hub plan marks", () => {
  it("packs welcome cover with short labels", () => {
    const marks = planHeaderMarks({
      access: {
        kind: "welcome",
        live: true,
        lapsed: false,
        label: "Welcome gift",
        daysLeft: 59,
        until: new Date("2026-12-02T18:30:00.000Z"),
      },
      used: 2,
      limit: 20,
    });
    expect(marks.map((item) => `${item.hint}:${item.text}`)).toEqual([
      "Plan:Welcome gift",
      "Days left:59",
      "Expiry date:3 Dec",
      "Profiles used:2 of 20",
    ]);
  });

  it("keeps a real pending request visible without inactive usage or days left", () => {
    const marks = planHeaderMarks({
      access: { kind: "none", live: false, lapsed: false, label: "Plan needed", daysLeft: 0, until: null },
      pendingName: "Gold",
      used: 0,
      limit: 0,
    });
    expect(marks.map((item) => `${item.hint}:${item.text}`)).toEqual(["Plan:No plan", "Waiting:Gold"]);
  });

  it("shows the expired date instead of 4 of 0, zero days, or a placeholder request", () => {
    const marks = planHeaderMarks({
      access: {
        kind: "none",
        live: false,
        lapsed: true,
        label: "Licence ended",
        daysLeft: 0,
        until: new Date("2026-12-02T18:30:00.000Z"),
      },
      used: 4,
      limit: 0,
    });
    expect(marks.map((item) => `${item.hint}:${item.text}`)).toEqual(["Plan:Ended", "Expired on:3 Dec"]);
  });

  it("names house cover Staff or Admin and shows profiles used", () => {
    expect(
      planHeaderMarks({
        access: { kind: "house", live: true, lapsed: false, label: "Staff house access", daysLeft: 0, until: null },
        used: 14,
        limit: null,
      }).map((item) => `${item.hint}:${item.text}`),
    ).toEqual(["Plan:Staff", "Profiles used:14"]);
    expect(
      planHeaderMarks({
        access: { kind: "house", live: true, lapsed: false, label: "Admin house access", daysLeft: 0, until: null },
        used: 3,
        limit: null,
      }).find((item) => item.id === "plan")?.text,
    ).toBe("Admin");
  });

  it("does not imply zero usage when the hub has no profile usage to show", () => {
    const marks = planHeaderMarks({
      access: { kind: "house", live: true, lapsed: false, label: "Staff house access", daysLeft: 0, until: null },
      used: null,
      limit: null,
    });
    expect(marks.map(({ id }) => id)).toEqual(["plan"]);
  });
});
