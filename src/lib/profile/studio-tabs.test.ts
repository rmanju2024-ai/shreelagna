import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { studioTabClass, studioTabId } from "./studio-tabs";

describe("studio tab helpers", () => {
  it("lives in a server-safe module", () => {
    const src = readFileSync(resolve(process.cwd(), "src/lib/profile/studio-tabs.ts"), "utf8");
    expect(src).not.toMatch(/['"]use client['"]/);
    const edit = readFileSync(resolve(process.cwd(), "src/app/app/profiles/profile-edit-screen.tsx"), "utf8");
    expect(edit).toContain('from "@/lib/profile/studio-tabs"');
    expect(edit).not.toMatch(/studioTabId.*from "@\/app\/app\/profiles\/profile-studio"/);
  });

  it("builds tab ids and classes", () => {
    expect(studioTabId("album")).toBe("studio-tab-album");
    expect(studioTabClass(true)).toContain("is-current");
    expect(studioTabClass(false, true)).toContain("is-done");
  });
});
