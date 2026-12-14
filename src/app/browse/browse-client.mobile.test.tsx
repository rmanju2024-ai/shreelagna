// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ComponentProps } from "react";
import {
  BrowseClient,
  DISCOVER_PREVIEW_LIMIT,
  discoverFeedHref,
  discoverResultsHref,
} from "./browse-client";
import { EMPTY_BROWSE_FILTERS } from "@/lib/match/browse-filters";
import type { BrowseView } from "@/lib/match/browse-match";
import type { BrowseCardNote } from "./browse-card";
import type { BrowseScoreRow } from "@/lib/match/browse-match";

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


function emptyLists(): Record<BrowseView, BrowseScoreRow[]> {
  return {
    smart: [],
    fits: [],
    prefers: [],
    kundali: [],
    nearby: [],
    community: [],
    custom: [],
  };
}

function makeProfiles(count: number, prefix = "p") {
  const catalog: Record<string, BrowseCardNote> = {};
  const rows: BrowseScoreRow[] = [];
  for (let i = 0; i < count; i += 1) {
    const id = `${prefix}${i}`;
    catalog[id] = {
      id,
      href: `/browse/${id}`,
      name: `Name ${i}`,
      city: "Bengaluru",
      state: "Karnataka",
      date_of_birth: "1996-01-15",
    };
    rows.push({ id, score: "13/15 of your preference" });
  }
  return { catalog, rows };
}

function show(extra: Partial<ComponentProps<typeof BrowseClient>> = {}) {
  return render(
    <BrowseClient
      lookingFor="Bride"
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

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("discoverResultsHref", () => {
  it("keeps the selected category and custom filters", () => {
    expect(discoverResultsHref("smart")).toBe("/browse?all=1&view=smart");
    expect(discoverResultsHref("custom", { ...EMPTY_BROWSE_FILTERS, q: "Priya", ageMin: 25, city: ["Bengaluru"] })).toBe(
      "/browse?all=1&view=custom&q=Priya&age_min=25&city=Bengaluru",
    );
    expect(discoverResultsHref("custom", { ...EMPTY_BROWSE_FILTERS, ageMin: 25, city: ["Bengaluru"] })).toBe(
      "/browse?all=1&view=custom&age_min=25&city=Bengaluru",
    );
  });
});

describe("discoverFeedHref", () => {
  it("opens Discover on the chosen category tab", () => {
    expect(discoverFeedHref("smart")).toBe("/browse");
    expect(discoverFeedHref("nearby")).toBe("/browse?view=nearby");
  });
});

describe("Discover feed", () => {
  it("keeps shortlist and blocked as explained icons", () => {
    show();
    const shortlist = screen.getByRole("link", { name: /shortlist — saved to revisit/i });
    const blocklist = screen.getByRole("link", { name: /blocklist — hidden from discover/i });
    expect(shortlist.getAttribute("href")).toBe("/app/shortlist");
    expect(blocklist.getAttribute("href")).toBe("/app/blocked");
    fireEvent.mouseEnter(shortlist);
    expect(screen.getByRole("tooltip", { name: /shortlist — saved to revisit/i })).toBeTruthy();
    fireEvent.mouseLeave(shortlist);
    fireEvent.mouseEnter(blocklist);
    expect(screen.getByRole("tooltip", { name: /blocklist — hidden from discover/i })).toBeTruthy();
  });

  it("shows categories as tabs and lists the active tab only", () => {
    show();
    expect(screen.getByRole("tablist", { name: "Match categories" })).toBeTruthy();
    for (const label of ["Smart picks", "Kundali match", "Nearby", "Same community", "Advanced filter"]) {
      expect(screen.getByRole("tab", { name: new RegExp(label, "i") })).toBeTruthy();
    }
    expect(screen.getByRole("tab", { name: /smart picks/i }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByText(/Closest to the preferences on your profile/i)).toBeTruthy();
    expect(screen.queryByRole("link", { name: /view all/i })).toBeNull();
  });

  it("switches the listed profiles when a tab is selected", () => {
    const smart = makeProfiles(2, "s");
    const nearby = makeProfiles(1, "n");
    show({
      catalog: { ...smart.catalog, ...nearby.catalog },
      lists: { ...emptyLists(), smart: smart.rows, nearby: nearby.rows },
    });
    expect(screen.getByRole("link", { name: /name 0/i })).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: /nearby/i }));
    expect(screen.getByRole("tab", { name: /nearby/i }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByText(/Profiles close to where you live/i)).toBeTruthy();
    expect(screen.getAllByRole("link", { name: /name \d/i })).toHaveLength(1);
    expect(screen.getByRole("link", { name: /name 0/i }).getAttribute("href")).toBe("/browse/n0");
  });

  it("lists the preview profiles for the active tab without claiming a sampled count is the total", () => {
    const { catalog, rows } = makeProfiles(12);
    show({ catalog, lists: { ...emptyLists(), smart: rows.slice(0, DISCOVER_PREVIEW_LIMIT) }, feedInfo: { sampled: 100 } });
    expect(screen.getAllByRole("link", { name: /name \d/i })).toHaveLength(DISCOVER_PREVIEW_LIMIT);
    expect(screen.getByRole("link", { name: /^View all profiles/ }).getAttribute("href")).toBe("/browse?all=1&view=smart");
    expect(screen.queryByRole("link", { name: /view all 12/i })).toBeNull();
  });

  it("links View all to that category when more matches exist", () => {
    const total = DISCOVER_PREVIEW_LIMIT + 2;
    const { catalog, rows } = makeProfiles(DISCOVER_PREVIEW_LIMIT);
    show({
      catalog,
      lists: { ...emptyLists(), smart: rows },
      feedInfo: { sampled: 40, counts: { smart: total } },
    });
    const viewAll = screen.getByRole("link", { name: new RegExp(`view all ${total} profiles`, "i") });
    expect(viewAll.getAttribute("href")).toBe("/browse?all=1&view=smart");
  });

  it("switches Filter like other tabs on the Discover feed", () => {
    const { catalog, rows } = makeProfiles(3, "c");
    show({ catalog, lists: { ...emptyLists(), smart: rows }, religions: ["Hindu"], communities: ["Iyer"] });
    expect(screen.queryByRole("button", { name: /^apply$/i })).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: /advanced filter/i }));
    expect(screen.getByRole("tab", { name: /advanced filter/i }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("button", { name: /^apply$/i })).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: /smart picks/i }));
    expect(screen.getByRole("tab", { name: /smart picks/i }).getAttribute("aria-selected")).toBe("true");
    expect(screen.queryByRole("button", { name: /^apply$/i })).toBeNull();
    expect(screen.getByRole("link", { name: /name 0/i })).toBeTruthy();
  });

  it("filter page shows the editor and posts Apply to results", () => {
    routerMocks.push.mockClear();
    show({ initialView: "custom", filterPage: true, religions: ["Hindu"], communities: ["Iyer"] });
    expect(screen.queryByRole("link", { name: /name 0/i })).toBeNull();
    expect(screen.queryByRole("link", { name: /back to discover/i })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /^apply$/i }));
    expect(routerMocks.push).toHaveBeenCalled();
    expect(String(routerMocks.push.mock.calls[0]?.[0])).toContain("/browse?");
    expect(String(routerMocks.push.mock.calls[0]?.[0])).toContain("all=1");
  });

  it("dedicated filter route switches categories without remounting Discover", () => {
    routerMocks.push.mockClear();
    const { catalog, rows } = makeProfiles(1);
    show({
      initialView: "custom",
      filterPage: true,
      religions: [],
      communities: [],
      catalog,
      lists: { ...emptyLists(), smart: rows },
    });
    fireEvent.click(screen.getByRole("tab", { name: /smart picks/i }));
    expect(routerMocks.push).not.toHaveBeenCalled();
    expect(screen.getByRole("tab", { name: /smart picks/i }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("link", { name: /name 0/i })).toBeTruthy();
  });
});

describe("Discover results", () => {
  it("lists one category vertically with ten per page and soft-switches tabs", () => {
    const smart = makeProfiles(11, "s");
    const nearby = makeProfiles(1, "n");
    show({
      catalog: { ...smart.catalog, ...nearby.catalog },
      lists: { ...emptyLists(), smart: smart.rows, nearby: nearby.rows },
      fullResults: true,
      serverResults: { page: 1, pageSize: 10, total: 11 },
    });
    expect(screen.getByRole("heading", { level: 1, name: "Find your Bride" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: /smart picks/i }).getAttribute("aria-selected")).toBe("true");
    expect(screen.queryByRole("link", { name: /preview/i })).toBeNull();
    expect(screen.getByRole("link", { name: /name 0/i })).toBeTruthy();
    expect(screen.queryByRole("link", { name: /name 10/i })).toBeNull();
    expect(screen.getByText("Page 1 of 2")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^Next$/i }));
    expect(screen.getByRole("link", { name: /name 10/i })).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: /nearby/i }));
    expect(screen.getByRole("tab", { name: /nearby/i }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByText(/Profiles close to where you live/i)).toBeTruthy();
    expect(screen.getByRole("link", { name: /name 0/i }).getAttribute("href")).toContain("/browse/n0");
  });

  it("shows the member and error gates", () => {
    show({ notice: "Create a profile first, then search.", user: false });
    expect(screen.getByRole("heading", { name: /begin with a profile/i })).toBeTruthy();
    expect(screen.getByRole("link", { name: /sign in with google/i })).toBeTruthy();
    expect(screen.queryByText(/Closest to the preferences on your profile/i)).toBeNull();

    cleanup();
    show({ error: "unavailable" });
    expect(screen.getByText(/hidden or no longer available/i)).toBeTruthy();
  });
});
