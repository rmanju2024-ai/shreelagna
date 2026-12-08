import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { PROFILE_SECTION_NAV } from "@/lib/profile/sections";

const screen = readFileSync(resolve(process.cwd(), "src/app/app/profiles/profile-edit-screen.tsx"), "utf8");

describe("amend profile tabs", () => {
  it("links each house chapter to its own edit section", () => {
    expect(screen).toContain("?edit=1&section=${tab}");
    expect(screen).toContain("PROFILE_SECTION_NAV");
    for (const tab of PROFILE_SECTION_NAV) {
      expect(tab.id).toBeTruthy();
    }
    expect(PROFILE_SECTION_NAV.map((tab) => tab.id)).toEqual([
      "album",
      "personal",
      "about",
      "work",
      "family",
      "faith",
      "partner",
    ]);
    expect(PROFILE_SECTION_NAV.find((tab) => tab.id === "album")?.short).toBe("Photos");
    expect(PROFILE_SECTION_NAV.find((tab) => tab.id === "faith")?.label).toBe("Faith & Kundali");
    expect(PROFILE_SECTION_NAV.find((tab) => tab.id === "partner")?.short).toBe("Match");
  });

  it("keeps Save and Cancel on album and form chapters", () => {
    expect(screen).toContain("BackToMyProfile");
    expect(screen).toContain("edit=1&section=album&saved=1");
    expect(screen).toContain("Cancel");
    expect(screen).toMatch(/\n\s+Save\r?\n/);
    expect(screen).toContain("section={formSection}");
  });

  it("uses the same Edit profile head for member and staff", () => {
    expect(screen).toContain("Edit profile");
    expect(screen).not.toContain("is-staff-edit");
    expect(screen).not.toContain("Amend profile");
    expect(screen).not.toContain("Staff edit");
  });
});
