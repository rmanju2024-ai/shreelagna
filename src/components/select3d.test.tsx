// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Select3d, selectLetterBand, selectLetterKey } from "./select3d";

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
    expect(selectLetterBand("Bengaluru")).toBe("A-F");
    expect(selectLetterBand("Hyderabad")).toBe("G-L");
    expect(selectLetterBand("Mumbai")).toBe("M-R");
    expect(selectLetterBand("Surat")).toBe("S-Z");
  });

  it("happy: long lists use A–F style bands and keep Done visible", () => {
    const cities = [
      "Ahmedabad", "Bengaluru", "Chennai", "Delhi", "Ernakulam", "Hyderabad",
      "Indore", "Jaipur", "Kolkata", "Lucknow", "Mumbai", "Nagpur", "Pune",
      "Rajkot", "Surat",
    ];
    render(
      <Select3d
        multiple
        name="city"
        values={[]}
        items={cities}
        anyLabel="Any city"
        onValuesChange={() => {}}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /any city/i }));
    const list = screen.getByRole("listbox");
    expect(within(list).getByPlaceholderText(/type to find/i)).toBeTruthy();
    expect(within(list).getByRole("button", { name: /^All$/i })).toBeTruthy();
    expect(within(list).getByRole("button", { name: /^A–F$/i })).toBeTruthy();
    expect(within(list).getByRole("button", { name: /^G–L$/i })).toBeTruthy();
    expect(within(list).getByRole("button", { name: /^M–R$/i })).toBeTruthy();
    expect(within(list).getByRole("button", { name: /^S–Z$/i })).toBeTruthy();
    expect(within(list).queryByRole("button", { name: /^B$/i })).toBeNull();
    expect(within(list).getByRole("button", { name: /^done$/i })).toBeTruthy();
    expect(within(list).getByRole("button", { name: /any city/i })).toBeTruthy();
    expect(within(list).getByRole("option", { name: /ahmedabad/i })).toBeTruthy();
    fireEvent.click(within(list).getByRole("button", { name: /^M–R$/i }));
    expect(within(list).getByRole("option", { name: /mumbai/i })).toBeTruthy();
    expect(within(list).queryByRole("option", { name: /chennai/i })).toBeNull();
    fireEvent.change(within(list).getByPlaceholderText(/type to find/i), { target: { value: "mum" } });
    expect(within(list).getByRole("option", { name: /mumbai/i })).toBeTruthy();
  });
});

describe("Select3d single (phone + laptop)", () => {
  const communities = [
    "Brahmin", "Gowda", "Lingayat", "Muslim", "Nair", "Okkaliga", "Reddy",
    "Shetty", "Sikh", "Vokkaliga",
  ];

  it("happy: long single lists get find, letter bands, and Done on phone and laptop", () => {
    for (const laptop of [false, true]) {
      cleanup();
      Object.defineProperty(window, "matchMedia", {
        configurable: true,
        value: vi.fn().mockImplementation((query: string) => ({
          matches: laptop && query.includes("min-width: 821px"),
          media: query,
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
        })),
      });
      render(
        <Select3d name="community" defaultValue="" items={communities} aria-label="Community" />,
      );
      fireEvent.click(screen.getByRole("button", { name: /community/i }));
      const list = screen.getByRole("listbox");
      expect(within(list).getByPlaceholderText(/type to find/i)).toBeTruthy();
      expect(within(list).getByRole("button", { name: /^All$/i })).toBeTruthy();
      expect(within(list).getByRole("button", { name: /^G–L$/i })).toBeTruthy();
      expect(within(list).queryByRole("button", { name: /^L$/i })).toBeNull();
      expect(within(list).getByRole("button", { name: /^done$/i })).toBeTruthy();
      fireEvent.change(within(list).getByPlaceholderText(/type to find/i), { target: { value: "red" } });
      expect(within(list).getByRole("option", { name: /^reddy$/i })).toBeTruthy();
      expect(within(list).queryByRole("option", { name: /^brahmin$/i })).toBeNull();
      fireEvent.click(within(list).getByRole("button", { name: /^done$/i }));
      expect(screen.queryByRole("listbox")).toBeNull();
    }
  });

  it("unhappy: short single lists stay compact without find wall or Done", () => {
    render(
      <Select3d name="blood" defaultValue="" items={["A+", "B+", "O+"]} aria-label="Blood group" />,
    );
    fireEvent.click(screen.getByRole("button", { name: /blood group/i }));
    const list = screen.getByRole("listbox");
    expect(within(list).queryByPlaceholderText(/type to find/i)).toBeNull();
    expect(within(list).queryByRole("button", { name: /^All$/i })).toBeNull();
    expect(within(list).queryByRole("button", { name: /^done$/i })).toBeNull();
  });

  it("happy: picking a value bubbles input/change so a parent form can mark dirty", () => {
    const onFormSignal = vi.fn();
    render(
      <form onInput={onFormSignal} onChange={onFormSignal}>
        <Select3d name="blood" defaultValue="" items={["A+", "B+", "O+"]} aria-label="Blood group" />
      </form>,
    );
    fireEvent.click(screen.getByRole("button", { name: /blood group/i }));
    fireEvent.click(within(screen.getByRole("listbox")).getByRole("option", { name: /^a\+$/i }));
    expect(onFormSignal).toHaveBeenCalled();
    expect(screen.getByRole("button", { name: /blood group/i }).textContent).toContain("A+");
  });

  it("unhappy: dirty probe has no name so it is never submitted with the form", () => {
    const { container } = render(
      <form>
        <Select3d name="blood" defaultValue="" items={["A+", "B+"]} aria-label="Blood group" />
      </form>,
    );
    fireEvent.click(screen.getByRole("button", { name: /blood group/i }));
    fireEvent.click(within(screen.getByRole("listbox")).getByRole("option", { name: /^a\+$/i }));
    const probe = container.querySelector('input[data-select3d-signal="1"]');
    expect(probe).toBeTruthy();
    expect(probe?.getAttribute("name")).toBeNull();
    expect((container.querySelector('select[name="blood"]') as HTMLSelectElement).value).toBe("A+");
  });
});

describe("Select3d native value", () => {
  it("happy: saved values missing from the list still exist on the native select", () => {
    const { container } = render(
      <Select3d name="occupation" required defaultValue="Advertising professional">
        <option value="">Select</option>
        <option>Engineer</option>
      </Select3d>,
    );
    const native = container.querySelector("select[name='occupation']") as HTMLSelectElement;
    expect(native.value).toBe("Advertising professional");
    expect([...native.options].some((row) => row.value === "Advertising professional")).toBe(true);
  });
});

describe("Select3d multi dirty signal", () => {
  it("happy: multi pick bubbles after microtask so parent forms mark dirty", async () => {
    const onFormSignal = vi.fn();
    render(
      <form onInput={onFormSignal} onChange={onFormSignal}>
        <Select3d
          multiple
          name="income"
          values={[]}
          items={["More than ₹5 lakh", "More than ₹10 lakh"]}
          keepOrder
          letters={false}
          anyLabel="Any income"
          onValuesChange={() => {}}
        />
      </form>,
    );
    fireEvent.click(screen.getByRole("button", { name: /any income/i }));
    fireEvent.click(within(screen.getByRole("listbox")).getByRole("option", { name: /more than ₹10 lakh/i }));
    await waitFor(() => expect(onFormSignal).toHaveBeenCalled());
  });
});
