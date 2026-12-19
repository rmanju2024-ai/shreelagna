// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { EMPTY_BROWSE_FILTERS } from "@/lib/match/browse-filters";
import { emptyBrowseBuckets, type BrowseScoreRow } from "@/lib/match/browse-match";
import { BrowseClient } from "./browse-client";

// A move to another page that never finishes, so the wait stays on screen like a slow server.
let finish: () => void = () => undefined;
const push = vi.fn(
  () => new Promise<void>((resolve) => {
    finish = resolve;
  }),
);

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push, back: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/browse",
}));

beforeEach(() => {
  push.mockClear();
});
afterEach(() => {
  // End any unfinished move, then tear the page down.
  finish();
  finish = () => undefined;
  cleanup();
});

function feed() {
  const lists = emptyBrowseBuckets<BrowseScoreRow>();
  lists.smart = [{ id: "a", score: null }];
  return render(
    <BrowseClient
      lookingFor="Bride"
      notice={null}
      user
      initialView="smart"
      initialFilters={EMPTY_BROWSE_FILTERS}
      catalog={{ a: { id: "a", href: "/browse/a", name: "Asha" } }}
      lists={lists}
      religions={[]}
      communities={[]}
      feedInfo={{ sampled: 1, counts: { smart: 60, custom: 100 } }}
    />,
  );
}

function results() {
  const lists = emptyBrowseBuckets<BrowseScoreRow>();
  lists.custom = [{ id: "a", score: null }];
  return render(
    <BrowseClient
      lookingFor="Bride"
      notice={null}
      user
      initialView="custom"
      initialFilters={EMPTY_BROWSE_FILTERS}
      catalog={{ a: { id: "a", href: "/browse/a", name: "Asha" } }}
      lists={lists}
      religions={[]}
      communities={[]}
      fullResults
      serverResults={{ page: 1, pageSize: 10, total: 35 }}
    />,
  );
}

it("says what is loading the moment All profiles is tapped on the feed", () => {
  feed();
  expect(screen.queryByRole("status", { name: "" })).toBeNull();
  fireEvent.click(screen.getByRole("tab", { name: /all profiles/i }));
  expect(push).toHaveBeenCalledTimes(1);
  expect(screen.getByText("Loading All profiles…")).toBeTruthy();
  // The old list is swapped for placeholders, and the tab already looks selected.
  expect(screen.getByLabelText("Loading profiles")).toBeTruthy();
  expect(screen.queryByRole("link", { name: /asha/i })).toBeNull();
  expect(screen.getByRole("tab", { name: /all profiles/i }).getAttribute("aria-selected")).toBe("true");
});

it("clears the wait once the page has arrived", async () => {
  feed();
  fireEvent.click(screen.getByRole("tab", { name: /all profiles/i }));
  expect(screen.getByText("Loading All profiles…")).toBeTruthy();
  await act(async () => {
    finish();
  });
  await waitFor(() => expect(screen.queryByText(/^Loading /)).toBeNull());
});

it("says what is loading when going from All profiles back to a category", () => {
  results();
  fireEvent.click(screen.getByRole("tab", { name: /smart picks/i }));
  expect(screen.getByText("Loading Smart picks…")).toBeTruthy();
  expect(screen.getByLabelText("Loading profiles")).toBeTruthy();
});

it("shows the wait on a page step and keeps new-tab clicks working", () => {
  results();
  const next = screen.getByRole("link", { name: "Next" });
  // Ctrl-click opens a new tab: the app must not hijack it.
  fireEvent.click(next, { ctrlKey: true });
  expect(push).not.toHaveBeenCalled();
  expect(screen.queryByText(/^Loading /)).toBeNull();
  fireEvent.click(next);
  expect(push).toHaveBeenCalledTimes(1);
  expect(String((push.mock.calls[0] as unknown[])[0])).toContain("page=2");
  expect(screen.getByText("Loading page 2…")).toBeTruthy();
});
