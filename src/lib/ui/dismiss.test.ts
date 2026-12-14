import { describe, expect, it, vi } from "vitest";
import {
  discoverResultsReturnHref,
  dismissTo,
  isAuthDeadEndPath,
  isProfileEditPath,
  profileLeaveTarget,
  profileOpenHref,
  withDiscoverResultsReturn,
  withProfileFrom,
} from "./dismiss";

describe("dismissTo", () => {
  it("replaces immediately when preferFallback is set (section-edit Close)", () => {
    vi.stubGlobal("window", {
      history: { length: 6 },
      location: { pathname: "/app/profiles/abc", search: "?edit=1&section=about" },
      setTimeout: () => 0,
    });
    const router = { back: vi.fn(), replace: vi.fn() };
    dismissTo(router as never, "/app/profiles/abc", { preferFallback: true });
    expect(router.back).not.toHaveBeenCalled();
    expect(router.replace).toHaveBeenCalledWith("/app/profiles/abc", { scroll: false });
    vi.unstubAllGlobals();
  });

  it("replaces when history.back lands on another edit section", () => {
    const location = { pathname: "/app/profiles/abc", search: "?edit=1&section=about" };
    vi.stubGlobal("window", {
      history: { length: 5 },
      location,
      setTimeout: (fn: () => void) => {
        location.search = "?edit=1&section=personal";
        fn();
        return 0;
      },
    });
    const router = { back: vi.fn(), replace: vi.fn() };
    dismissTo(router as never, "/app/profiles/abc");
    expect(router.back).toHaveBeenCalled();
    expect(router.replace).toHaveBeenCalledWith("/app/profiles/abc", { scroll: false });
    vi.unstubAllGlobals();
  });

  it("goes back immediately when there is history", () => {
    vi.stubGlobal("window", {
      history: { length: 4 },
      location: { pathname: "/browse/abc", search: "" },
      setTimeout: () => 0,
    });
    const router = { back: vi.fn(), replace: vi.fn() };
    dismissTo(router as never, "/browse");
    expect(router.back).toHaveBeenCalledTimes(1);
    expect(router.replace).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("replaces with the fallback when back did not leave the overlay", () => {
    vi.stubGlobal("window", {
      history: { length: 3 },
      location: { pathname: "/browse/abc", search: "" },
      setTimeout: (fn: () => void) => {
        fn();
        return 0;
      },
    });
    const router = { back: vi.fn(), replace: vi.fn() };
    dismissTo(router as never, "/browse");
    expect(router.back).toHaveBeenCalled();
    expect(router.replace).toHaveBeenCalledWith("/browse", { scroll: false });
    vi.unstubAllGlobals();
  });

  it("replaces with the fallback when back lands on login after OAuth", () => {
    const location = { pathname: "/browse/abc", search: "" };
    vi.stubGlobal("window", {
      history: { length: 4 },
      location,
      setTimeout: (fn: () => void) => {
        location.pathname = "/login";
        location.search = "?next=%2Fbrowse%2Fabc";
        fn();
        return 0;
      },
    });
    const router = { back: vi.fn(), replace: vi.fn() };
    dismissTo(router as never, "/browse");
    expect(router.back).toHaveBeenCalled();
    expect(router.replace).toHaveBeenCalledWith("/browse", { scroll: false });
    vi.unstubAllGlobals();
  });

  it("treats login and auth callback paths as dead ends", () => {
    expect(isAuthDeadEndPath("/login")).toBe(true);
    expect(isAuthDeadEndPath("/login?next=%2Fbrowse")).toBe(true);
    expect(isAuthDeadEndPath("/auth/callback")).toBe(true);
    expect(isAuthDeadEndPath("/browse/abc")).toBe(false);
  });

  it("detects amend-profile edit URLs that Close must exit in one step", () => {
    expect(isProfileEditPath("/app/profiles/abc?edit=1&section=personal")).toBe(true);
    expect(isProfileEditPath("/app/profiles/abc?edit=1&saved=1&section=about")).toBe(true);
    expect(isProfileEditPath("/app/profiles/abc")).toBe(false);
    expect(isProfileEditPath("/app/profiles/abc?tab=about")).toBe(false);
  });

  it("replaces with the fallback when there is no history", () => {
    vi.stubGlobal("window", {
      history: { length: 1 },
      location: { pathname: "/browse/abc", search: "" },
      setTimeout,
    });
    const router = { back: vi.fn(), replace: vi.fn() };
    dismissTo(router as never, "/browse");
    expect(router.back).not.toHaveBeenCalled();
    expect(router.replace).toHaveBeenCalledWith("/browse", { scroll: false });
    vi.unstubAllGlobals();
  });

  it("sends every list back to its own section with a Close label", () => {
    expect(profileLeaveTarget("shortlist")).toEqual({ href: "/app/shortlist", label: "Close" });
    expect(profileLeaveTarget("blocked")).toEqual({ href: "/app/blocked", label: "Close" });
    expect(profileLeaveTarget("likes")).toEqual({ href: "/app/interests", label: "Close" });
    expect(profileLeaveTarget("alerts")).toEqual({ href: "/app/alerts", label: "Close" });
    expect(profileLeaveTarget("chat")).toEqual({ href: "/app/chat", label: "Close" });
    expect(profileLeaveTarget("plans")).toEqual({ href: "/app/plans", label: "Close" });
    expect(profileLeaveTarget()).toEqual({ href: "/browse", label: "Close" });
    expect(profileOpenHref("p1", "shortlist")).toBe("/browse/p1?from=shortlist");
    expect(profileOpenHref("p1", "blocked")).toBe("/browse/p1?from=blocked");
    expect(profileOpenHref("p1", "look")).toBe("/desk/people?open=p1&from=look");
    expect(profileOpenHref("p1", "desk")).toBe("/desk/people?open=p1&peek=profile");
    expect(profileOpenHref("p1", "safety")).toBe("/desk/people?open=p1&peek=profile");
    expect(withProfileFrom("/browse/p1", "alerts")).toBe("/browse/p1?from=alerts");
    expect(withProfileFrom("/app/chat", "alerts")).toBe("/app/chat");
  });

  it("carries the exact results page without allowing an unrelated return destination", () => {
    const results = "/browse/results?view=custom&city=Mysuru&city=Bengaluru&page=3";
    const href = withDiscoverResultsReturn(profileOpenHref("p1", "discover"), results);
    const url = new URL(href, "https://local.invalid");
    expect(url.pathname).toBe("/browse/p1");
    expect(url.searchParams.get("from")).toBe("discover");
    expect(discoverResultsReturnHref(url.searchParams.get("returnTo"))).toBe(results);
    for (const invalid of ["https://offsite.example/browse/results", "//offsite.example", "/browse/results-other", "/app/account", "/browse/results#profile"]) {
      expect(discoverResultsReturnHref(invalid)).toBeNull();
    }
    expect(discoverResultsReturnHref("/browse?all=1&view=custom&city=Mysuru")).toBe(
      "/browse?all=1&view=custom&city=Mysuru",
    );
  });
});
