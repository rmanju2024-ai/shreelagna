// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { EMPTY_BROWSE_FILTERS } from "@/lib/match/browse-filters";
import { emptyBrowseBuckets, type BrowseScoreRow } from "@/lib/match/browse-match";
import { BrowseClient } from "./browse-client";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

afterEach(cleanup);

it("renders an already filtered server page, exact total and URL-backed pager", () => {
  const lists = emptyBrowseBuckets<BrowseScoreRow>();
  lists.custom = [{ id: "older-match", score: null }];
  render(
    <BrowseClient
      lookingFor="Bride"
      notice={null}
      user
      initialView="custom"
      initialFilters={{ ...EMPTY_BROWSE_FILTERS, city: ["Mysuru"] }}
      catalog={{ "older-match": { id: "older-match", href: "/browse/older-match", name: "Older match" } }}
      lists={lists}
      religions={[]}
      communities={[]}
      fullResults
      serverResults={{ page: 11, pageSize: 10, total: 115 }}
    />,
  );
  expect(screen.getByText(/^115 profiles/)).toBeTruthy();
  expect(screen.getByText("Page 11 of 12")).toBeTruthy();
  expect(screen.getByRole("link", { name: /Older match/i })).toBeTruthy();
  for (const [label, page] of [["Previous", "10"], ["Next", "12"]]) {
    const href = screen.getByRole("link", { name: label }).getAttribute("href");
    const url = new URL(href ?? "", "http://localhost");
    expect(url.pathname).toBe("/browse/results");
    expect(url.searchParams.get("page")).toBe(page);
    expect(url.searchParams.get("city")).toBe("Mysuru");
  }
});

it("submits edited filters to the server results route and keeps the selected city", () => {
  const filters = { ...EMPTY_BROWSE_FILTERS, city: ["Mysuru"] };
  render(<BrowseClient lookingFor="Bride" notice={null} user initialView="custom" initialFilters={filters}
    catalog={{}} lists={emptyBrowseBuckets()} religions={[]} communities={[]} filterPage
    serverResults={{ page: 1, pageSize: 10, total: 0 }} />);
  fireEvent.change(screen.getByRole("spinbutton", { name: "Age from" }), { target: { value: "25" } });
  fireEvent.click(screen.getByRole("button", { name: "Apply" }));
  expect(push).toHaveBeenLastCalledWith("/browse/results?view=custom&age_min=25&city=Mysuru");
});

it("shows a retry with the same search instead of asking the member to create a profile", () => {
  render(<BrowseClient lookingFor="Bride" notice="Search temporarily unavailable." noticeKind="retry" user
    initialView="custom" initialFilters={{ ...EMPTY_BROWSE_FILTERS, city: ["Mysuru"] }}
    catalog={{}} lists={emptyBrowseBuckets()} religions={[]} communities={[]} fullResults />);
  expect(screen.queryByRole("link", { name: /Create a profile/ })).toBeNull();
  expect(screen.getByRole("link", { name: "Try again" }).getAttribute("href")).toBe("/browse/results?view=custom&city=Mysuru&page=1");
});
