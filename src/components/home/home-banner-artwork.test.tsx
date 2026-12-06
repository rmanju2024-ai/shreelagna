// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { HomeBannerArtwork } from "./home-banner-artwork";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function stubIdleAsTimeout() {
  vi.stubGlobal("requestIdleCallback", (cb: () => void) => window.setTimeout(cb, 0));
  vi.stubGlobal("cancelIdleCallback", (id: number) => window.clearTimeout(id));
}

it("loops muted and inline without buttons, and keeps the still as a fallback", async () => {
  vi.useFakeTimers();
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  stubIdleAsTimeout();
  const { container } = render(<HomeBannerArtwork />);
  expect(container.querySelector("video")).toBeNull();
  expect(container.querySelector("img")?.getAttribute("src")).toBe("/graphics/home-banner-still.webp");
  await act(async () => {
    vi.runAllTimers();
  });
  const video = container.querySelector("video")!;
  expect(video.autoplay).toBe(true);
  expect(video.muted).toBe(true);
  expect(video.playsInline).toBe(true);
  expect(video.controls).toBe(false);
  expect(video.loop).toBe(true);
  expect(screen.queryByRole("button")).toBeNull();
  expect(video.style.opacity).toBe("0");
  fireEvent.playing(video);
  expect(video.style.opacity).toBe("1");
  fireEvent.error(video);
  expect(video.style.opacity).toBe("0");
});

it("does not fetch the video when reduced motion is enabled", async () => {
  vi.useFakeTimers();
  let matches = true;
  const listener: { change?: () => void } = {};
  vi.stubGlobal("matchMedia", () => ({
    matches,
    addEventListener: (_event: string, change: () => void) => {
      listener.change = change;
    },
    removeEventListener: vi.fn(),
  }));
  stubIdleAsTimeout();
  const { container } = render(<HomeBannerArtwork />);
  await act(async () => {
    vi.runAllTimers();
  });
  expect(container.querySelector("video")).toBeNull();
  expect(container.querySelector("img")).toBeTruthy();
  await act(async () => {
    matches = false;
    listener.change?.();
  });
  await act(async () => {
    vi.runAllTimers();
  });
  expect(container.querySelector("video")).toBeTruthy();
  await act(async () => {
    matches = true;
    listener.change?.();
  });
  expect(container.querySelector("video")).toBeNull();
});
