// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { EMPTY_BROWSE_FILTERS, parseBrowseFilters } from "@/lib/match/browse-filters";
import { emptyBrowseBuckets, type BrowseScoreRow } from "@/lib/match/browse-match";
import { BrowseClient } from "./browse-client";

const replace = vi.fn();
const push = vi.fn();
const assign = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push, back: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/browse",
}));

beforeEach(() => {
  vi.stubGlobal("location", { ...window.location, assign });
});

afterEach(() => {
  cleanup();
  replace.mockClear();
  push.mockClear();
  assign.mockClear();
  vi.unstubAllGlobals();
});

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
  expect(profile.searchParams.get("returnTo")).toBe("/browse?all=1&view=custom&city=Mysuru&page=11");
  for (const [label, page] of [["Previous", "10"], ["Next", "12"]]) {
    const href = screen.getByRole("link", { name: label }).getAttribute("href");
    const url = new URL(href ?? "", "http://localhost");
    expect(url.pathname).toBe("/browse");
    expect(url.searchParams.get("all")).toBe("1");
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
  expect(form.getAttribute("action")).toBe("/browse");
  expect(form.method).toBe("get");
  const data = Object.fromEntries(new FormData(form)) as Record<string, string>;
  expect(data.view).toBe("custom");
  expect(data.all).toBe("1");
  expect(parseBrowseFilters(data)).toEqual({ ...filters, ageMin: 25 });
  expect(fireEvent.submit(form)).toBe(false);
  expect(push).toHaveBeenCalled();
  expect(replace).not.toHaveBeenCalled();
  const href = String(push.mock.calls[0]?.[0] ?? "");
  expect(href).toContain("view=custom");
  expect(href).toContain("city=Mysuru");
  expect(href).toContain("age_min=25");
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
  expect(fireEvent.submit(form)).toBe(false);
  expect(push).toHaveBeenCalled();
  expect(String(push.mock.calls[0]?.[0])).toContain("/browse?");
  expect(replace).not.toHaveBeenCalled();
});

it("shows a retry with the same search instead of asking the member to create a profile", () => {
  render(<BrowseClient lookingFor="Bride" notice="Search temporarily unavailable." noticeKind="retry" user
    initialView="custom" initialFilters={{ ...EMPTY_BROWSE_FILTERS, city: ["Mysuru"] }}
    catalog={{}} lists={emptyBrowseBuckets()} religions={[]} communities={[]} fullResults />);
  expect(screen.queryByRole("link", { name: /Create a profile/ })).toBeNull();
  expect(screen.getByRole("link", { name: "Try again" }).getAttribute("href")).toBe("/browse?all=1&view=custom&city=Mysuru&page=1");
});
