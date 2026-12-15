// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ComponentProps } from "react";
import { BrowseClient, DISCOVER_PREVIEW_LIMIT, discoverResultsHref } from "./browse-client";
import { EMPTY_BROWSE_FILTERS } from "@/lib/match/browse-filters";
import type { BrowseView } from "@/lib/match/browse-match";
import type { BrowseCardNote } from "./browse-card";
import type { BrowseScoreRow } from "@/lib/match/browse-match";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), back: vi.fn(), refresh: vi.fn() }),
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

function makeProfiles(count: number) {
  const catalog: Record<string, BrowseCardNote> = {};
  const rows: BrowseScoreRow[] = [];
  for (let i = 0; i < count; i += 1) {
    const id = `p${i}`;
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
      religions={["Hindu"]}
      communities={["Brahmin"]}
      {...extra}
    />,
  );
}

afterEach(cleanup);

describe("laptop Discover browsing", () => {
  it("shows the search hero, category tabs, filter control and journey icons together", () => {
    show();
    expect(screen.getByRole("heading", { level: 1, name: "Find your Bride" })).toBeTruthy();
    expect(screen.getByRole("tablist", { name: "Match categories" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: /advanced filter/i }).tagName).toBe("BUTTON");
    expect(screen.getByText("Advanced filter")).toBeTruthy();
    expect(screen.getByRole("navigation", { name: "Your Discover journey" })).toBeTruthy();
    const shortlist = screen.getByRole("link", { name: /shortlist — saved to revisit/i });
    const blocklist = screen.getByRole("link", { name: /blocklist — hidden from discover/i });
    expect(shortlist).toBeTruthy();
    expect(blocklist).toBeTruthy();
    fireEvent.mouseEnter(shortlist);
    expect(screen.getByRole("tooltip", { name: /shortlist — saved to revisit/i })).toBeTruthy();
    fireEvent.mouseLeave(shortlist);
    fireEvent.mouseEnter(blocklist);
    expect(screen.getByRole("tooltip", { name: /blocklist — hidden from discover/i })).toBeTruthy();
  });

  it("lists the active tab vertically and opens the full category list", () => {
    const { catalog, rows } = makeProfiles(6);
    show({ catalog, lists: { ...emptyLists(), smart: rows } });
    expect(screen.getByRole("tab", { name: /smart picks/i }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByText(/Closest to the preferences on your profile/i)).toBeTruthy();
    expect(screen.getByRole("tab", { name: /kundali/i })).toBeTruthy();
    expect(screen.getAllByRole("link", { name: /name \d/i })).toHaveLength(6);
    expect(screen.queryByRole("link", { name: /view all/i })).toBeNull();
  });

  it("keeps the home tab to ten profiles and sends the rest to View all", () => {
    const { catalog, rows } = makeProfiles(DISCOVER_PREVIEW_LIMIT);
    show({
      catalog,
      lists: { ...emptyLists(), smart: rows },
      feedInfo: { sampled: 40, counts: { smart: 12 } },
    });
    expect(screen.getByRole("link", { name: /view all 12 profiles/i }).getAttribute("href")).toBe(
      discoverResultsHref("smart"),
    );
    expect(screen.getAllByRole("link", { name: /name \d/i })).toHaveLength(DISCOVER_PREVIEW_LIMIT);
    expect(screen.queryByRole("link", { name: /name 10/i })).toBeNull();
    expect(screen.queryByRole("link", { name: /name 11/i })).toBeNull();
  });

  it("shows a shared match under each tab when selected", () => {
    const { catalog, rows } = makeProfiles(1);
    show({
      catalog,
      lists: {
        ...emptyLists(),
        smart: rows,
        kundali: rows,
        nearby: rows,
        community: rows,
      },
    });
    expect(screen.getAllByRole("link", { name: /name 0/i })).toHaveLength(1);
    fireEvent.click(screen.getByRole("tab", { name: /kundali/i }));
    expect(screen.getByText(/Kundali score 18 of 36/i)).toBeTruthy();
    expect(screen.getByRole("link", { name: /name 0/i })).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: /nearby/i }));
    expect(screen.getByText(/Profiles close to where you live/i)).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: /same community/i }));
    expect(screen.getByText(/People from your community and faith circle/i)).toBeTruthy();
  });

  it("opens a tall results list with paging on a laptop", () => {
    const { catalog, rows } = makeProfiles(11);
    show({
      catalog,
      lists: { ...emptyLists(), smart: rows },
      fullResults: true,
      serverResults: { page: 1, pageSize: 10, total: 11 },
    });
    expect(screen.getByRole("heading", { level: 1, name: "Find your Bride" })).toBeTruthy();
    expect(screen.getByRole("tablist", { name: "Match categories" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: /smart picks/i }).getAttribute("aria-selected")).toBe("true");
    expect(screen.queryByRole("link", { name: /preview/i })).toBeNull();
    expect(screen.getByRole("tab", { name: /advanced filter/i })).toBeTruthy();
    expect(screen.getByText("Page 1 of 2")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^Next$/i }));
    expect(screen.getByRole("link", { name: /name 10/i })).toBeTruthy();
  });

  it("lets a guest start from Discover without member rows", () => {
    show({ user: false, notice: "Sign in and create a profile to search." });
    expect(screen.getByRole("link", { name: /sign in with google/i }).getAttribute("href")).toBe("/login?next=%2Fbrowse");
    expect(screen.queryByRole("navigation", { name: "Your Discover journey" })).toBeNull();
    expect(screen.queryByText(/Closest to the preferences on your profile/i)).toBeNull();
  });
});
