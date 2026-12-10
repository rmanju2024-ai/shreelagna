// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_BROWSE_FILTERS } from "@/lib/match/browse-filters";
import { BrowseFilterDesk } from "./browse-filter-desk";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
}));

afterEach(cleanup);

beforeEach(() => {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query.includes("min-width: 821px"),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  });
});

function show(extra: Partial<Parameters<typeof BrowseFilterDesk>[0]> = {}) {
  return render(
    <BrowseFilterDesk
      filters={EMPTY_BROWSE_FILTERS}
      religions={["Hindu", "Jain", "Muslim", "Christian", "Sikh"]}
      communities={[
        "Brahmin",
        "Gowda",
        "Iyer",
        "Lingayat",
        "Nair",
        "Okkaliga",
        "Reddy",
        "Shetty",
        "Vokkaliga",
      ]}
      discover
      {...extra}
    />,
  );
}

describe("Browse filter desk pickers", () => {
  describe("happy path", () => {
    it("shows a premium Name or Profile ID find box on Discover", () => {
      show({ searchAction: "/browse/results" });
      const find = screen.getByRole("searchbox", { name: /name or profile id/i });
      expect(find.getAttribute("placeholder")).toMatch(/Priya|MC-/i);
      fireEvent.change(find, { target: { value: "Priya" } });
      expect((find as HTMLInputElement).value).toBe("Priya");
      expect(screen.getByText(/blocked and hidden profiles stay out/i)).toBeTruthy();
    });

    it(
      "state menu shows find, A–F bands, cities list, and Done",
      () => {
        show();
        fireEvent.click(screen.getByRole("button", { name: /any state/i }));
        const list = screen.getByRole("listbox");
        expect(within(list).getByPlaceholderText(/type to find/i)).toBeTruthy();
        expect(within(list).getByRole("button", { name: /^A–F$/i })).toBeTruthy();
        expect(within(list).getByRole("button", { name: /^G–L$/i })).toBeTruthy();
        expect(within(list).getByRole("button", { name: /^done$/i })).toBeTruthy();
        expect(within(list).getByRole("option", { name: /karnataka/i })).toBeTruthy();
        fireEvent.click(within(list).getByRole("option", { name: /karnataka/i }));
        expect(screen.getByRole("listbox")).toBeTruthy();
        fireEvent.click(within(list).getByRole("button", { name: /^done$/i }));
        expect(screen.queryByRole("listbox")).toBeNull();
        expect(screen.getByRole("button", { name: /karnataka/i })).toBeTruthy();
      },
      15_000,
    );

    it("education menu keeps options between letter bands and Done", () => {
      show();
      fireEvent.click(screen.getByRole("button", { name: /any education/i }));
      const list = screen.getByRole("listbox");
      expect(within(list).getByPlaceholderText(/type to find/i)).toBeTruthy();
      expect(within(list).getByRole("button", { name: /^A–F$/i })).toBeTruthy();
      expect(within(list).getByRole("option", { name: /b\.e\. \/ b\.tech/i })).toBeTruthy();
      expect(within(list).getByRole("button", { name: /^done$/i })).toBeTruthy();
      fireEvent.click(within(list).getByRole("button", { name: /^A–F$/i }));
      expect(within(list).getByRole("option", { name: /b\.com/i })).toBeTruthy();
      expect(within(list).queryByRole("option", { name: /^mba$/i })).toBeNull();
    });

    it("income more-than stays open until Done and has no letter wall", () => {
      show();
      fireEvent.click(screen.getByRole("button", { name: /any income|income more than/i }));
      const list = screen.getByRole("listbox");
      expect(within(list).queryByRole("button", { name: /^All$/i })).toBeNull();
      fireEvent.click(within(list).getByRole("option", { name: /more than ₹10 lakh/i }));
      expect(screen.getByRole("listbox")).toBeTruthy();
      fireEvent.click(within(list).getByRole("button", { name: /^done$/i }));
      expect(screen.queryByRole("listbox")).toBeNull();
    });

    it("community find narrows choices then Done closes", () => {
      show();
      fireEvent.click(screen.getByRole("button", { name: /any community/i }));
      const list = screen.getByRole("listbox");
      fireEvent.change(within(list).getByPlaceholderText(/type to find/i), { target: { value: "red" } });
      expect(within(list).getByRole("option", { name: /reddy/i })).toBeTruthy();
      expect(within(list).queryByRole("option", { name: /brahmin/i })).toBeNull();
      fireEvent.click(within(list).getByRole("option", { name: /reddy/i }));
      fireEvent.click(within(list).getByRole("button", { name: /^done$/i }));
      expect(screen.queryByRole("listbox")).toBeNull();
    });
  });

  describe("unhappy path", () => {
    it("city stays locked until a state is chosen outside discover", () => {
      show({ discover: false });
      const city = screen.getByRole("button", { name: /residence city.*choose a state first/i });
      expect(city).toHaveProperty("disabled", true);
      expect(city.textContent).toMatch(/choose a state first/i);
      fireEvent.click(city);
      expect(screen.queryByRole("listbox")).toBeNull();
    });

    it("age ending before starting shows an alert and blocks apply", () => {
      const onApply = vi.fn();
      show({ onApply });
      const min = document.querySelector<HTMLInputElement>('input[name="age_min"]')!;
      const max = document.querySelector<HTMLInputElement>('input[name="age_max"]')!;
      fireEvent.change(min, { target: { value: "35" } });
      fireEvent.change(max, { target: { value: "25" } });
      fireEvent.click(screen.getByRole("button", { name: /^apply$/i }));
      expect(screen.getByRole("alert").textContent).toMatch(/ending age/i);
      expect(onApply).not.toHaveBeenCalled();
    });

    it("find with no matches shows empty copy without losing Done", () => {
      show();
      fireEvent.click(screen.getByRole("button", { name: /any education/i }));
      const list = screen.getByRole("listbox");
      fireEvent.change(within(list).getByPlaceholderText(/type to find/i), {
        target: { value: "zzzz-no-degree" },
      });
      expect(within(list).getByText(/no matches/i)).toBeTruthy();
      expect(within(list).getByRole("button", { name: /^done$/i })).toBeTruthy();
      fireEvent.click(within(list).getByRole("button", { name: /^done$/i }));
      expect(screen.queryByRole("listbox")).toBeNull();
    });
  });
});
