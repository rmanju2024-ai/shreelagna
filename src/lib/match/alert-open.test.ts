import { describe, expect, it } from "vitest";
import { alertOpenHref, isBrowseMemberHref } from "./alert-open";

describe("alertOpenHref", () => {
  it("recognises member browse peeks only", () => {
    expect(isBrowseMemberHref("/browse/abc")).toBe(true);
    expect(isBrowseMemberHref("/browse/abc?from=alerts")).toBe(true);
    expect(isBrowseMemberHref("/browse/abc/report")).toBe(false);
    expect(isBrowseMemberHref("/browse/results?city=1")).toBe(false);
    expect(isBrowseMemberHref("/app/interests")).toBe(false);
  });

  it("strips profile opens for declined peers and keeps inbox links", () => {
    const closed = new Set(["krishna"]);
    expect(
      alertOpenHref({
        href: "/browse/krishna?from=alerts",
        matchProfileId: "krishna",
        closedPeerIds: closed,
      }),
    ).toBeNull();
    expect(
      alertOpenHref({
        href: "/app/interests",
        matchProfileId: "krishna",
        closedPeerIds: closed,
      }),
    ).toBe("/app/interests");
    expect(
      alertOpenHref({
        href: "/browse/nandini?from=alerts",
        matchProfileId: "nandini",
        closedPeerIds: closed,
      }),
    ).toBe("/browse/nandini?from=alerts");
  });
});
