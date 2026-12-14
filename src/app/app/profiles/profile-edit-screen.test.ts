import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { PROFILE_SECTION_NAV } from "@/lib/profile/sections";

const screen = readFileSync(resolve(process.cwd(), "src/app/app/profiles/profile-edit-screen.tsx"), "utf8");
const page = readFileSync(resolve(process.cwd(), "src/app/app/profiles/[id]/page.tsx"), "utf8");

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
    expect(screen).toContain("Cancel");
    expect(screen).toMatch(/\n\s+Done\r?\n/);
    expect(screen).toContain("cancelHref");
    expect(screen).toContain("section={formSection}");
    // Section tabs replace history so Close is not a stack of Personal → About → …
    expect(screen).toMatch(/href=\{tabHref\(tab\.id\)\}\s*replace/);
    expect(screen).toMatch(/href=\{cancelHref\}\s*replace/);
    expect(screen).toContain("saved={saved}");
  });

  it("loads the editor statically with a JSON-safe profile row", () => {
    expect(page).toContain("import { ProfileEditScreen }");
    expect(page).toContain("profileRecordForEdit");
    expect(page).not.toContain("await import(\"@/app/app/profiles/profile-edit-screen\")");
  });

  it("uses the same editor for member and staff, with a desk kicker for staff", () => {
    expect(screen).toContain("Edit profile");
    expect(screen).toContain("Desk edit");
    expect(screen).toContain("cancelHref={cancelHref}");
    expect(screen).not.toContain("is-staff-edit");
    expect(screen).not.toContain("Amend profile");
  });
});
