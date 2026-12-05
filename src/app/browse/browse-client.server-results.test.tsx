// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { EMPTY_BROWSE_FILTERS, parseBrowseFilters } from "@/lib/match/browse-filters";
import { emptyBrowseBuckets, type BrowseScoreRow } from "@/lib/match/browse-match";
import { BrowseClient } from "./browse-client";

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
  const profile = new URL(screen.getByRole("link", { name: /Older match/i }).getAttribute("href")!, "http://localhost");
  expect(profile.pathname).toBe("/browse/older-match");
  expect(profile.searchParams.get("returnTo")).toBe("/browse/results?view=custom&city=Mysuru&page=11");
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
  const apply = screen.getByRole("button", { name: "Apply" });
  const fields = screen.getByRole("spinbutton", { name: "Age to" });
  expect(fields.compareDocumentPosition(apply) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  const form = apply.closest("form")!;
  expect(form.getAttribute("action")).toBe("/browse/results");
  expect(form.method).toBe("get");
  const data = Object.fromEntries(new FormData(form)) as Record<string, string>;
  expect(data.view).toBe("custom");
  expect(parseBrowseFilters(data)).toEqual({ ...filters, ageMin: 25 });
  expect(fireEvent.submit(form)).toBe(true);
  expect(screen.getByRole("button", { name: "Searching…" }).hasAttribute("disabled")).toBe(true);
  expect(fireEvent.submit(form)).toBe(false);
  act(() => { window.dispatchEvent(new Event("pageshow")); });
  expect(screen.getByRole("button", { name: "Apply" }).hasAttribute("disabled")).toBe(false);
});

it("keeps a city independently searchable and explains an inverted age range before submitting", () => {
  render(<BrowseClient lookingFor="Bride" notice={null} user initialView="custom" initialFilters={EMPTY_BROWSE_FILTERS}
    catalog={{}} lists={emptyBrowseBuckets()} religions={[]} communities={[]} filterPage
    serverResults={{ page: 1, pageSize: 10, total: 0 }} />);
  const city = screen.getByRole("button", { name: "Residence city" }) as HTMLButtonElement;
  expect(city.disabled).toBe(false);
  const start = screen.getByRole("spinbutton", { name: "Age from" });
  const end = screen.getByRole("spinbutton", { name: "Age to" });
  fireEvent.change(start, { target: { value: "40" } });
  fireEvent.change(end, { target: { value: "30" } });
  const form = screen.getByRole("button", { name: "Apply" }).closest("form")!;
  expect(fireEvent.submit(form)).toBe(false);
  expect(screen.getByRole("alert").textContent).toMatch(/ending age/);
  expect(document.activeElement).toBe(end);
  fireEvent.change(end, { target: { value: "50" } });
  expect(fireEvent.submit(form)).toBe(true);
});

it("shows a retry with the same search instead of asking the member to create a profile", () => {
  render(<BrowseClient lookingFor="Bride" notice="Search temporarily unavailable." noticeKind="retry" user
    initialView="custom" initialFilters={{ ...EMPTY_BROWSE_FILTERS, city: ["Mysuru"] }}
    catalog={{}} lists={emptyBrowseBuckets()} religions={[]} communities={[]} fullResults />);
  expect(screen.queryByRole("link", { name: /Create a profile/ })).toBeNull();
  expect(screen.getByRole("link", { name: "Try again" }).getAttribute("href")).toBe("/browse/results?view=custom&city=Mysuru&page=1");
});
