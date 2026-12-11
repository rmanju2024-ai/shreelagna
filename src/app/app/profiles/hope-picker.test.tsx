// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HopePicker } from "./hope-picker";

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

describe("HopePicker form dirty signal", () => {
  it("happy: toggling a choice bubbles input/change so a parent form can mark dirty", async () => {
    const onFormSignal = vi.fn();
    render(
      <form onInput={onFormSignal} onChange={onFormSignal}>
        <HopePicker label="Languages" name="languages" options={["Kannada", "Tamil", "English"]} selected={[]} />
      </form>,
    );
    fireEvent.click(screen.getByRole("button", { name: /choose/i }));
    const list = screen.getByRole("dialog");
    fireEvent.click(within(list).getByLabelText(/^kannada$/i));
    await waitFor(() => expect(onFormSignal).toHaveBeenCalled());
    expect(document.querySelector('input[name="languages"][value="Kannada"]')).toBeTruthy();
  });

  it("unhappy: probe signal input has no name so it is not submitted", async () => {
    const { container } = render(
      <form>
        <HopePicker label="Hobbies" name="hobbies" options={["Reading", "Music"]} selected={["Reading"]} />
      </form>,
    );
    fireEvent.click(screen.getByRole("button", { name: /choose/i }));
    fireEvent.click(within(screen.getByRole("dialog")).getByLabelText(/^music$/i));
    await waitFor(() =>
      expect(container.querySelector('input[data-hope-signal="1"]')).toBeTruthy(),
    );
    expect(container.querySelector('input[data-hope-signal="1"]')?.getAttribute("name")).toBeNull();
  });
});
