// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { HomeBannerArtwork } from "./kalyan-banner";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("plays once, muted and inline without buttons, and keeps the still as a fallback", () => {
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  const { container } = render(<HomeBannerArtwork />);
  const video = container.querySelector("video")!;
  expect(video.autoplay).toBe(true);
  expect(video.muted).toBe(true);
  expect(video.playsInline).toBe(true);
  expect(video.controls).toBe(false);
  expect(video.loop).toBe(false);
  expect(screen.queryByRole("button")).toBeNull();
  expect(container.querySelector("img")?.getAttribute("src")).toBe("/graphics/home-banner-still.webp");
  expect(video.style.opacity).toBe("0");
  fireEvent.playing(video);
  expect(video.style.opacity).toBe("1");
  fireEvent.error(video);
  expect(video.style.opacity).toBe("0");
});

it("does not fetch the video when reduced motion is enabled", () => {
  let matches = true;
  const listener: { change?: () => void } = {};
  vi.stubGlobal("matchMedia", () => ({
    matches,
    addEventListener: (_event: string, change: () => void) => { listener.change = change; },
    removeEventListener: vi.fn(),
  }));
  const { container } = render(<HomeBannerArtwork />);
  expect(container.querySelector("video")).toBeNull();
  expect(container.querySelector("img")).toBeTruthy();
  act(() => { matches = false; listener.change?.(); });
  expect(container.querySelector("video")).toBeTruthy();
  act(() => { matches = true; listener.change?.(); });
  expect(container.querySelector("video")).toBeNull();
});
