// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { readProfileNeighbours, saveProfileTrail } from "@/lib/ui/profile-trail";

describe("profile trail", () => {
  beforeEach(() => window.sessionStorage.clear());

  it("finds the previous and next profile in list order", () => {
    saveProfileTrail(["/browse/a?from=discover", "/browse/b?from=discover", "/browse/c?from=discover"]);
    expect(readProfileNeighbours("b")).toMatchObject({ prev: "/browse/a?from=discover", next: "/browse/c?from=discover", index: 1, total: 3 });
    expect(readProfileNeighbours("a")?.prev).toBeNull();
    expect(readProfileNeighbours("c")?.next).toBeNull();
    expect(readProfileNeighbours("zzz")).toBeNull();
  });

  it("ignores links that are not profile pages", () => {
    saveProfileTrail(["https://evil.example/x", "//evil.example", "/browse/a"]);
    expect(readProfileNeighbours("a")).toBeNull();
  });
});
