// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CategoryTabStrip } from "./category-tab-strip";

afterEach(cleanup);

beforeEach(() => {
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
    configurable: true,
    value: vi.fn(),
  });
  Object.defineProperty(HTMLElement.prototype, "scrollBy", {
    configurable: true,
    value: vi.fn(),
  });
});

describe("CategoryTabStrip", () => {
  it("renders premium scroll arrows around the tablist", () => {
    render(
      <CategoryTabStrip label="Match categories" activeId="discover-tab-smart">
        <button type="button" role="tab" id="discover-tab-smart" data-tab-id="discover-tab-smart" aria-selected>
          Smart
        </button>
        <button type="button" role="tab" id="discover-tab-nearby" data-tab-id="discover-tab-nearby">
          Nearby
        </button>
      </CategoryTabStrip>,
    );
    expect(screen.getByRole("tablist", { name: "Match categories" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Show previous match categories" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Show more match categories" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Show more match categories" }));
  });
});
