// @vitest-environment jsdom

/**
 * Discover happy + unhappy paths across phone / tablet / laptop widths.
 * Real iOS/Android devices share the same hard-nav + responsive CSS paths covered here.
 */
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ComponentProps } from "react";
import { BrowseClient, discoverResultsHref } from "./browse-client";
import { EMPTY_BROWSE_FILTERS } from "@/lib/match/browse-filters";
import type { BrowseView } from "@/lib/match/browse-match";
import type { BrowseCardNote } from "./browse-card";
import type { BrowseScoreRow } from "@/lib/match/browse-match";
import { canBrowseDiscover, canSearchFamilies, canViewProfile } from "@/lib/profile/visibility";
import { browseSectionHref, browseSectionHrefWithSearch, discoverResultsReturnHref } from "@/lib/ui/dismiss";
import { BackLink } from "@/components/back-link";
import { DISCOVER_BATCH_SIZE, DISCOVER_SCAN_MAX_BATCHES } from "@/lib/match/browse-query";
import { browseFilterSummary, discoverFiltersPayload as filtersPayload } from "@/lib/match/browse-filters";

const routerMocks = vi.hoisted(() => ({
  replace: vi.fn(),
  push: vi.fn(),
  back: vi.fn(),
  refresh: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => routerMocks,
  usePathname: () => "/browse",
}));

const VIEWPORTS = [
  { name: "phone-portrait", width: 390, height: 844 },
  { name: "phone-landscape", width: 844, height: 390 },
  { name: "android-compact", width: 360, height: 800 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "laptop", width: 1280, height: 800 },
  { name: "desktop", width: 1440, height: 900 },
] as const;

function emptyLists(): Record<BrowseView, BrowseScoreRow[]> {
  return { smart: [], fits: [], prefers: [], kundali: [], nearby: [], community: [], custom: [] };
}

function makeProfiles(count: number) {
  const catalog: Record<string, BrowseCardNote> = {};
  const rows: BrowseScoreRow[] = [];
  for (let i = 0; i < count; i += 1) {
    const id = `p${i}`;
    catalog[id] = { id, href: `/browse/${id}`, name: `Name ${i}`, city: "Bengaluru", state: "Karnataka" };
    rows.push({ id, score: null });
  }
  return { catalog, rows };
}

function show(extra: Partial<ComponentProps<typeof BrowseClient>> = {}) {
  return render(
    <BrowseClient
      lookingFor="Groom"
      notice={null}
      user
      initialView="smart"
      initialFilters={EMPTY_BROWSE_FILTERS}
      catalog={{}}
      lists={emptyLists()}
      religions={[]}
      communities={[]}
      {...extra}
    />,
  );
}

function setViewport(width: number, height: number) {
  Object.defineProperty(window, "innerWidth", { configurable: true, value: width });
  Object.defineProperty(window, "innerHeight", { configurable: true, value: height });
  window.dispatchEvent(new Event("resize"));
}

beforeEach(() => {
  setViewport(390, 844);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Discover happy path", () => {
  it("feed shows tabs, filter entry, and journey icons", () => {
    show();
    expect(screen.getByRole("heading", { level: 1, name: /Find your Groom/i })).toBeTruthy();
    expect(screen.getByRole("tablist", { name: "Match categories" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: /advanced filter/i }).tagName).toBe("BUTTON");
    expect(screen.getByRole("navigation", { name: "Your Discover journey" })).toBeTruthy();
  });

  it("switches category tabs without leaving the feed", () => {
    const { catalog, rows } = makeProfiles(3);
    const lists = { ...emptyLists(), smart: rows, nearby: rows.slice(0, 1) };
    show({ catalog, lists });
    fireEvent.click(screen.getByRole("tab", { name: /nearby/i }));
    expect(screen.getByRole("tab", { name: /nearby/i }).getAttribute("aria-selected")).toBe("true");
    expect(document.querySelector(".discover-lane-lead.is-nearby")?.textContent).toMatch(/Profiles close to where you live/i);
    expect(screen.getAllByRole("link", { name: /name \d/i })).toHaveLength(1);
  });

  it("opens Filter as an in-page tab and returns to Smart without navigation", () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign });
    const { catalog, rows } = makeProfiles(2);
    show({ catalog, lists: { ...emptyLists(), smart: rows }, religions: ["Hindu"], communities: ["Iyer"] });
    fireEvent.click(screen.getByRole("tab", { name: /advanced filter/i }));
    expect(screen.getByRole("button", { name: /^apply$/i })).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: /smart picks/i }));
    expect(screen.getByRole("link", { name: /name 0/i })).toBeTruthy();
    expect(assign).not.toHaveBeenCalled();
  });

  it("View all uses hard navigation into results", () => {
    const { catalog, rows } = makeProfiles(12);
    show({
      catalog,
      lists: { ...emptyLists(), smart: rows.slice(0, 10) },
      feedInfo: { sampled: 100, counts: { smart: 42 } },
    });
    const viewAll = screen.getByRole("link", { name: /view all/i });
    expect(viewAll.getAttribute("href")).toBe(discoverResultsHref("smart"));
    expect(viewAll.tagName).toBe("A");
  });

  it("empty Advanced Filter results show No filters and Edit filters", () => {
    const { catalog, rows } = makeProfiles(2);
    const lists = { ...emptyLists(), custom: rows };
    show({
      catalog,
      lists,
      initialView: "custom",
      initialFilters: EMPTY_BROWSE_FILTERS,
      fullResults: true,
      serverResults: { page: 1, pageSize: 10, total: 2 },
    });
    expect(screen.getByText(/2 profiles · No filters/i)).toBeTruthy();
    expect(screen.getByRole("button", { name: /edit filters/i })).toBeTruthy();
  });

  it("keeps Smart / Nearby feed counts after Advanced Filter instead of resetting to zero", () => {
    sessionStorage.setItem("mc-discover-feed-counts-v1", JSON.stringify({ smart: 12, nearby: 5, kundali: 3 }));
    const { catalog, rows } = makeProfiles(2);
    show({
      catalog,
      lists: { ...emptyLists(), custom: rows },
      initialView: "custom",
      initialFilters: EMPTY_BROWSE_FILTERS,
      fullResults: true,
      serverResults: { page: 1, pageSize: 10, total: 2 },
    });
    expect(screen.getByRole("tab", { name: /smart picks/i }).textContent).toMatch(/12/);
    expect(screen.getByRole("tab", { name: /nearby/i }).textContent).toMatch(/5/);
    expect(screen.getByRole("tab", { name: /kundali/i }).textContent).toMatch(/3/);
    expect(screen.getByRole("tab", { name: /smart picks/i }).textContent).not.toMatch(/^.*\b0\b.*Smart/i);
  });

  it("keeps live category counts when Advanced Filter opens on the feed", () => {
    const smart = makeProfiles(3);
    const nearby = {
      catalog: { n0: { id: "n0", href: "/browse/n0", name: "Near 0", city: "Mysuru", state: "Karnataka" } },
      rows: [{ id: "n0", score: null }],
    };
    show({
      catalog: { ...smart.catalog, ...nearby.catalog },
      lists: { ...emptyLists(), smart: smart.rows, nearby: nearby.rows },
      feedInfo: { sampled: 20, counts: { smart: 11, kundali: 0, nearby: 1, community: 3 } },
    });
    expect(screen.getByRole("tab", { name: /smart picks/i }).textContent).toMatch(/11/);
    fireEvent.click(screen.getByRole("tab", { name: /advanced filter/i }));
    expect(screen.getByRole("button", { name: /^apply$/i })).toBeTruthy();
    expect(screen.getByRole("tab", { name: /smart picks/i }).textContent).toMatch(/11/);
    expect(screen.getByRole("tab", { name: /nearby/i }).textContent).toMatch(/1/);
    expect(screen.getByRole("tab", { name: /same community/i }).textContent).toMatch(/3/);
    expect(screen.getByRole("tab", { name: /kundali/i }).textContent).toMatch(/0/);
  });

  it("filter-only page still shows remembered category counts", () => {
    sessionStorage.setItem(
      "mc-discover-feed-counts-v1",
      JSON.stringify({ smart: 11, kundali: 0, nearby: 1, community: 3 }),
    );
    show({
      catalog: {},
      lists: emptyLists(),
      filterPage: true,
      religions: ["Hindu"],
      communities: ["Iyer"],
    });
    expect(screen.getByRole("button", { name: /^apply$/i })).toBeTruthy();
    expect(screen.getByRole("tab", { name: /smart picks/i }).textContent).toMatch(/11/);
    expect(screen.getByRole("tab", { name: /nearby/i }).textContent).toMatch(/1/);
  });

  it("active custom filters summarize choices on the results head", () => {
    const filters = { ...EMPTY_BROWSE_FILTERS, ageMin: 25, ageMax: 32, city: ["Bengaluru"] };
    show({
      catalog: {},
      lists: emptyLists(),
      initialView: "custom",
      initialFilters: filters,
      fullResults: true,
      serverResults: { page: 1, pageSize: 10, total: 0 },
    });
    expect(screen.getByText(/0 profiles · 25–32 yrs, Bengaluru/i)).toBeTruthy();
    expect(screen.getByText(/no one matches these filters/i)).toBeTruthy();
  });

  it("ranked View all explains the 300-profile scan cap", () => {
    const { catalog, rows } = makeProfiles(3);
    show({
      catalog,
      lists: { ...emptyLists(), smart: rows },
      initialView: "smart",
      fullResults: true,
      serverResults: { page: 1, pageSize: 10, total: 3 },
    });
    expect(screen.getByText(new RegExp(`up to ${DISCOVER_BATCH_SIZE * DISCOVER_SCAN_MAX_BATCHES}`))).toBeTruthy();
  });

  it("filter Apply stays on Discover with view=custom", () => {
    routerMocks.push.mockClear();
    show({
      initialView: "custom",
      filterPage: true,
      religions: ["Hindu"],
      communities: ["Iyer"],
    });
    fireEvent.submit(screen.getByRole("button", { name: "Apply" }).closest("form")!);
    expect(routerMocks.push).toHaveBeenCalled();
    expect(String(routerMocks.push.mock.calls[0]?.[0])).toContain("/browse?");
    expect(String(routerMocks.push.mock.calls[0]?.[0])).toContain("view=custom");
    expect(String(routerMocks.push.mock.calls[0]?.[0])).toContain("all=1");
  });

  it("results card carries returnTo so Back restores the exact page", () => {
    const { catalog, rows } = makeProfiles(1);
    show({
      catalog,
      lists: { ...emptyLists(), custom: rows },
      initialView: "custom",
      initialFilters: { ...EMPTY_BROWSE_FILTERS, city: ["Mysuru"] },
      fullResults: true,
      serverResults: { page: 2, pageSize: 10, total: 12 },
    });
    const href = screen.getByRole("link", { name: /name 0/i }).getAttribute("href")!;
    const url = new URL(href, "http://localhost");
    expect(url.searchParams.get("from")).toBe("discover");
    expect(url.searchParams.get("returnTo")).toBe("/browse?all=1&view=custom&city=Mysuru&page=2");
  });
});

describe("Discover unhappy path", () => {
  it.each([
    ["sign_in", "Sign in with Google"],
    ["new_profile", "Create a profile"],
    ["choose_profile", "Go to Home"],
    ["restricted", "View your profile"],
  ] as const)("gate %s shows a recovery action", (kind, action) => {
    show({ notice: "Blocked from search.", noticeKind: kind, user: kind !== "sign_in" });
    expect(screen.getByRole("link", { name: action })).toBeTruthy();
    expect(screen.getByRole("link", { name: /contact support/i })).toBeTruthy();
  });

  it("retry gate hard-navs back to the same results search", () => {
    show({
      notice: "Matches could not load.",
      noticeKind: "retry",
      user: true,
      initialView: "custom",
      initialFilters: { ...EMPTY_BROWSE_FILTERS, city: ["Mysuru"] },
      fullResults: true,
    });
    const retry = screen.getByRole("link", { name: "Try again" });
    expect(retry.getAttribute("href")).toBe("/browse?all=1&view=custom&city=Mysuru&page=1");
  });

  it("empty eligible pool without filters explains eligibility, not missing Apply", () => {
    show({
      catalog: {},
      lists: emptyLists(),
      initialView: "custom",
      initialFilters: EMPTY_BROWSE_FILTERS,
      fullResults: true,
      serverResults: { page: 1, pageSize: 10, total: 0 },
    });
    expect(screen.getByText(/no eligible profiles right now/i)).toBeTruthy();
  });

  it("inverted age range blocks Apply on every viewport", () => {
    for (const vp of VIEWPORTS) {
      cleanup();
      setViewport(vp.width, vp.height);
      const assign = vi.fn();
      vi.stubGlobal("location", { ...window.location, assign });
      show({ initialView: "custom", filterPage: true, religions: [], communities: [] });
      fireEvent.change(screen.getByRole("spinbutton", { name: "Age from" }), { target: { value: "40" } });
      fireEvent.change(screen.getByRole("spinbutton", { name: "Age to" }), { target: { value: "25" } });
      fireEvent.submit(screen.getByRole("button", { name: "Apply" }).closest("form")!);
      expect(screen.getByRole("alert").textContent).toMatch(/ending age/i);
      expect(assign).not.toHaveBeenCalled();
    }
  }, 15_000);

  it("on_hold may browse and open cards, but chat stays locked", () => {
    expect(canBrowseDiscover("on_hold")).toBe(true);
    expect(canSearchFamilies("on_hold")).toBe(false);
    expect(
      canViewProfile({
        viewerType: "vadhu",
        viewerStatus: "on_hold",
        targetType: "vara",
        targetStatus: "active",
        isOwner: false,
        isStaff: false,
      }),
    ).toBe(true);
  });

  it("in-review profiles stay openable to peers; owner cannot start new chat", () => {
    expect(canBrowseDiscover("pending_review")).toBe(true);
    expect(canSearchFamilies("pending_review")).toBe(false);
    expect(
      canViewProfile({
        viewerType: "vara",
        viewerStatus: "active",
        targetType: "vadhu",
        targetStatus: "pending_review",
        isOwner: false,
        isStaff: false,
      }),
    ).toBe(true);
    expect(
      canViewProfile({
        viewerType: "vara",
        viewerStatus: "pending_review",
        targetType: "vadhu",
        targetStatus: "active",
        isOwner: false,
        isStaff: false,
      }),
    ).toBe(true);
  });

  it("banned / married cannot browse Discover", () => {
    expect(canBrowseDiscover("banned")).toBe(false);
    expect(canBrowseDiscover("married")).toBe(false);
    show({
      notice: "Discover is closed for this profile.",
      noticeKind: "restricted",
      user: true,
    });
    expect(screen.getByText(/Discover is closed for this profile/i)).toBeTruthy();
    expect(screen.getByRole("link", { name: "View your profile" })).toBeTruthy();
    expect(
      canViewProfile({
        viewerType: "vadhu",
        viewerStatus: "banned",
        targetType: "vara",
        targetStatus: "active",
        isOwner: false,
        isStaff: false,
      }),
    ).toBe(false);
  });

  it("flash errors for need_profile and unavailable stay visible on the board", () => {
    const { rerender } = show({ error: "need_profile" });
    expect(screen.getByText(/create and activate a profile/i)).toBeTruthy();
    rerender(
      <BrowseClient
        lookingFor="Groom"
        notice={null}
        user
        error="unavailable"
        initialView="smart"
        initialFilters={EMPTY_BROWSE_FILTERS}
        catalog={{}}
        lists={emptyLists()}
        religions={[]}
        communities={[]}
      />,
    );
    expect(screen.getByText(/hidden or no longer available/i)).toBeTruthy();
  });
});

describe("Discover navigation traps", () => {
  it("rewrites reserved filter/results ids with query intact", () => {
    expect(browseSectionHref("filter")).toBe("/browse/filter");
    expect(browseSectionHref("results")).toBe("/browse/results");
    expect(browseSectionHrefWithSearch("results", { view: "custom", city: "Mysuru", all: "1" })).toBe(
      "/browse/results?view=custom&city=Mysuru&all=1",
    );
  });

  it("Back to results uses full document navigation", () => {
    const href = "/browse/results?view=custom&city=Mysuru&page=3";
    expect(discoverResultsReturnHref(href)).toBe(href);
    render(<BackLink fallback={href}>Back to results</BackLink>);
    const link = screen.getByRole("link", { name: "Back to results" });
    const prevented = vi.fn();
    document.addEventListener("click", (event) => prevented(event.defaultPrevented), { once: true });
    fireEvent.click(link);
    expect(link.getAttribute("href")).toBe(href);
    expect(prevented).toHaveBeenCalledWith(false);
  });

  it("empty filters serialize as {} for discover_page", () => {
    expect(filtersPayload(EMPTY_BROWSE_FILTERS)).toEqual({});
    expect(browseFilterSummary(EMPTY_BROWSE_FILTERS)).toBe("No filters");
  });
});

describe("Discover responsive surfaces", () => {
  it.each(VIEWPORTS)("$name keeps Filter + tabs reachable", ({ width, height }) => {
    setViewport(width, height);
    const { catalog, rows } = makeProfiles(4);
    const { container } = show({ catalog, lists: { ...emptyLists(), smart: rows } });
    expect(window.innerWidth).toBe(width);
    expect(window.innerHeight).toBe(height);
    expect(screen.getByRole("tablist", { name: "Match categories" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: /advanced filter/i })).toBeTruthy();
    expect(within(container).getAllByRole("link", { name: /name \d/i }).length).toBeGreaterThan(0);
  });

  it("filter editor stays usable on compact Android width", () => {
    setViewport(360, 800);
    show({
      initialView: "custom",
      filterPage: true,
      religions: ["Hindu"],
      communities: ["Iyer"],
      fromProfile: { city: ["Bengaluru"], religion: ["Hindu"] },
    });
    expect(screen.getByRole("button", { name: "Apply" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Clear" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Residence city" })).toBeTruthy();
  });
});
