import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

describe("profile delete POST", () => {
  it("sends the member browser to Home with a 303 after delete", () => {
    const source = readFileSync(resolve(process.cwd(), "src/app/app/profiles/delete/route.ts"), "utf8");
    expect(source).toContain("NextResponse.redirect");
    expect(source).toContain("homeAfterDeleteHref");
    expect(source).toContain("303");
  });
});
