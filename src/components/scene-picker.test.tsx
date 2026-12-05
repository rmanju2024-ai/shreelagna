// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { SCENE_COOKIE, writeSceneCookie } from "@/lib/ui/scenes";
import { ScenePicker } from "./scene-picker";

afterEach(() => {
  cleanup();
  document.documentElement.removeAttribute("data-scene");
  document.cookie = `${SCENE_COOKIE}=; path=/; max-age=0`;
});

it("keeps the active Settings theme in sync with immediate changes from either picker", () => {
  render(<ScenePicker initial="wedding" />);
  const royal = screen.getByRole("button", { name: "Royal foil 3D" });
  const dusk = screen.getByRole("button", { name: "Silk dusk 3D" });
  const rain = screen.getByRole("button", { name: "Monsoon grove" });
  expect(royal.getAttribute("aria-pressed")).toBe("true");

  act(() => writeSceneCookie("dusk"));
  expect(dusk.getAttribute("aria-pressed")).toBe("true");
  expect(royal.getAttribute("aria-pressed")).toBe("false");

  fireEvent.click(rain);
  expect(document.cookie).toContain(`${SCENE_COOKIE}=rain`);
  expect(document.documentElement.dataset.scene).toBe("rain");
  expect(rain.getAttribute("aria-pressed")).toBe("true");
  expect(dusk.getAttribute("aria-pressed")).toBe("false");
});
