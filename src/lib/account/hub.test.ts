import { describe, expect, it } from "vitest";
import { ACCOUNT_GROUPS, accountGroupsForStatus, accountProfileName, isAccountSection } from "./hub";

describe("account hub", () => {
  it("keeps every section reachable from the board", () => {
    expect(ACCOUNT_GROUPS.map((group) => group.id)).toEqual(["journey", "privacy", "membership", "closing"]);
    const hrefs = ACCOUNT_GROUPS.flatMap((group) => group.items.map((item) => item.href));
    expect(hrefs).toContain("/app");
    expect(hrefs).not.toContain("/app/chat");
    expect(hrefs).toContain("/app/settings");
    expect(hrefs).toContain("/app/plans");
    expect(hrefs).toContain("/app/help?tab=help");
    expect(hrefs).not.toContain("/app/help?tab=requests");
    expect(hrefs).toContain("/app/settings/closing");
    expect(hrefs).toContain("/app/help?tab=faq");
  });

  it("hides matching and safety tools from the hub after Marriage fixed or Closed", () => {
    for (const status of ["married", "banned"] as const) {
      const hrefs = accountGroupsForStatus(status).flatMap((group) => group.items.map((item) => item.href));
      expect(hrefs, status).toContain("/app");
      expect(hrefs, status).toContain("/app/settings");
      expect(hrefs, status).toContain("/app/plans");
      expect(hrefs, status).toContain("/app/settings/closing");
      expect(hrefs, status).toContain("/app/help?tab=help");
      expect(hrefs, status).not.toContain("/app/shortlist");
      expect(hrefs, status).not.toContain("/app/blocked");
      expect(hrefs, status).not.toContain("/app/safety");
      expect(hrefs, status).not.toContain("/app/verification");
    }
  });

  it("only appends a missing surname and does not invent a profile name", () => {
    expect(accountProfileName({ subject_full_name: " Ananya  Rao ", surname: " rao " })).toBe("Ananya Rao");
    expect(accountProfileName({ subject_full_name: "Sarangi", surname: "Ran" })).toBe("Sarangi Ran");
    expect(accountProfileName({ subject_full_name: null })).toBe("Unnamed profile");
  });

  it("keeps the dock on Account in its member pages without taking over other sections", () => {
    for (const path of ["/app", "/app/account", "/app/profiles/abc", "/app/settings/closing", "/app/shortlist", "/app/blocked", "/app/safety", "/app/verification", "/app/plans"]) {
      expect(isAccountSection(path), path).toBe(true);
    }
    for (const path of ["/", "/app/help", "/app/chat/a", "/app/interests", "/app/alerts", "/browse", "/app/safety-other", "/desk/plans", "/about"]) {
      expect(isAccountSection(path), path).toBe(false);
    }
  });
});
