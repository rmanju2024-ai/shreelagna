import { describe, expect, it } from "vitest";
import { isResumeFault } from "./resume-recovery";
import { isEntryPath, isRestorablePath, parseRememberedRoute, ROUTE_MEMORY_TTL_MS } from "./route-memory";
import { claimResumeRefresh } from "./resume-refresh";

describe("route memory", () => {
  const now = 1_000_000_000_000;
  const saved = (path: string, at = now - 1000) => JSON.stringify({ path, y: 420, at });

  it("restores member pages with their scroll position", () => {
    expect(parseRememberedRoute(saved("/app/chat?c=1"), now)).toEqual({ path: "/app/chat?c=1", y: 420, at: now - 1000 });
    expect(isRestorablePath("/browse")).toBe(true);
    expect(isRestorablePath("/about?tab=help")).toBe(true);
  });

  it("ignores stale, unsafe or non-member routes", () => {
    expect(parseRememberedRoute(saved("/app", now - ROUTE_MEMORY_TTL_MS - 1), now)).toBeNull();
    expect(parseRememberedRoute(saved("//evil.example"), now)).toBeNull();
    expect(parseRememberedRoute(saved("/login"), now)).toBeNull();
    expect(parseRememberedRoute("not json", now)).toBeNull();
    expect(isRestorablePath("/app/profiles/new")).toBe(false);
  });

  it("treats only the launch pages as entry points", () => {
    expect(isEntryPath("/")).toBe(true);
    expect(isEntryPath("/app")).toBe(true);
    expect(isEntryPath("/app/chat")).toBe(false);
  });
});

describe("resume recovery", () => {
  it("recognises stale-network and stale-bundle faults only", () => {
    expect(isResumeFault(new Error("Failed to fetch"))).toBe(true);
    expect(isResumeFault({ name: "ChunkLoadError", message: "Loading chunk 12 failed" })).toBe(true);
    expect(isResumeFault(new Error("Cannot read properties of undefined"))).toBe(false);
  });

  it("lets only one live component refresh per unlock", () => {
    const t = 5_000_000;
    expect(claimResumeRefresh(t)).toBe(true);
    expect(claimResumeRefresh(t + 500)).toBe(false);
    expect(claimResumeRefresh(t + 5000)).toBe(true);
  });
});
