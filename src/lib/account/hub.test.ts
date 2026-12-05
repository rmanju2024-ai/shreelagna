import { describe, expect, it } from "vitest";
import { ACCOUNT_GROUPS, accountInboxCounts, accountOwnerName, bannerProfileChip } from "./hub";

describe("account hub", () => {
  it("keeps every section reachable from the board", () => {
    expect(ACCOUNT_GROUPS.map((group) => group.id)).toEqual(["journey", "privacy", "membership", "closing"]);
    const hrefs = ACCOUNT_GROUPS.flatMap((group) => group.items.map((item) => item.href));
    expect(hrefs).toContain("/app");
    expect(hrefs).not.toContain("/app/chat");
    expect(hrefs).toContain("/app/settings");
    expect(hrefs).toContain("/app/plans");
    expect(hrefs).toContain("/contact");
    expect(hrefs).toContain("/about?tab=requests");
    expect(hrefs).toContain("/app/settings/closing");
    expect(hrefs).toContain("/about?tab=faq");
  });

  it("maps unread counts onto inbox cards", () => {
    expect(accountInboxCounts({ chatUnread: 2, alertUnread: 4, likesPending: 1 })["/app/alerts"]).toBe(4);
    expect(accountInboxCounts({ chatUnread: 2, alertUnread: 4, likesPending: 1 })["/app/interests"]).toBe(1);
  });

  it("names the account from the active profile", () => {
    expect(
      accountOwnerName(
        [
          { id: "a", subject_full_name: "Older Draft" },
          { id: "b", subject_full_name: "Ananya Rao" },
        ],
        "b",
        "Gmail Name",
      ),
    ).toBe("Ananya Rao");
    expect(accountOwnerName([], null, "Priya")).toBe("Priya");
  });

  it("labels the header chip when a profile is missing", () => {
    expect(bannerProfileChip("Ananya Rao")).toEqual({ label: "Ananya Rao", pending: false });
    expect(bannerProfileChip("  ")).toEqual({ label: "Not created yet", pending: true });
    expect(bannerProfileChip(null)).toEqual({ label: "Not created yet", pending: true });
  });
});
