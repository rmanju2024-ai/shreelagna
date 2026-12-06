// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Select3d, selectLetterKey } from "./select3d";

afterEach(cleanup);

beforeEach(() => {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  });
});

describe("Select3d multi", () => {
  it("happy: keeps choices open until Done, then closes", () => {
    const onValuesChange = vi.fn();
    render(
      <Select3d
        multiple
        name="income"
        values={[]}
        items={["More than ₹5 lakh", "More than ₹10 lakh", "More than ₹15 lakh"]}
        keepOrder
        letters={false}
        anyLabel="Any income"
        onValuesChange={onValuesChange}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /any income/i }));
    const list = screen.getByRole("listbox");
    fireEvent.click(within(list).getByRole("option", { name: /more than ₹10 lakh/i }));
    expect(onValuesChange).toHaveBeenCalledWith(["More than ₹10 lakh"]);
    expect(screen.getByRole("listbox")).toBeTruthy();
    fireEvent.click(within(list).getByRole("button", { name: /^done$/i }));
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("unhappy: Any closes the menu without leaving a stuck overlay", () => {
    render(
      <Select3d
        multiple
        name="city"
        values={["Bengaluru"]}
        items={["Bengaluru", "Mysuru"]}
        anyLabel="Any city"
        onValuesChange={() => {}}
      />,
    );
    fireEvent.click(screen.getByRole("button", { expanded: false }));
    const list = screen.getByRole("listbox");
    fireEvent.click(within(list).getByText("Any city"));
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("letter keys skip More than / currency prefixes", () => {
    expect(selectLetterKey("More than ₹15 lakh")).toBe("#");
    expect(selectLetterKey("Bengaluru")).toBe("B");
    expect(selectLetterKey("Up to ₹5 lakh")).toBe("#");
  });
});
