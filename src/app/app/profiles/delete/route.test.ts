import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

describe("profile delete POST", () => {
  it("sends the member to the public Home host, not localhost", () => {
    const source = readFileSync(resolve(process.cwd(), "src/app/app/profiles/delete/route.ts"), "utf8");
    expect(source).toContain("NextResponse.redirect");
    expect(source).toContain("homeAfterDeleteHref");
    expect(source).toContain("publicSiteOrigin");
    expect(source).not.toContain("request.nextUrl.origin");
    expect(source).not.toContain("requestSiteOrigin");
    expect(source).toContain("303");
    expect(source).toContain("/app/settings/closing");
    expect(source).not.toContain("edit");
  });
});
