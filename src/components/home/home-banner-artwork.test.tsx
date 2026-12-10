// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { BANNER_STILL_SRC, BANNER_VIDEO_ATTRS, BANNER_VIDEO_SRC } from "./banner-video-policy";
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

function stubWideMotion() {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("max-width") ? false : query.includes("prefers-reduced-motion") ? false : false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
}

it("happy path: mounts shared muted loop video over the still", async () => {
  vi.useFakeTimers();
  stubWideMotion();
  stubIdleAsTimeout();
  HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue(undefined);
  const { container } = render(<HomeBannerArtwork />);
  expect(container.querySelector("video")).toBeNull();
  expect(container.querySelector("img")?.getAttribute("src")).toBe(BANNER_STILL_SRC);
  await act(async () => {
    vi.runAllTimers();
  });
  const video = container.querySelector("video")!;
  expect(video.getAttribute("src")).toBe(BANNER_VIDEO_SRC);
  expect(video.className).toBe(BANNER_VIDEO_ATTRS.className);
  expect(video.autoplay).toBe(BANNER_VIDEO_ATTRS.autoPlay);
  expect(video.muted).toBe(BANNER_VIDEO_ATTRS.muted);
  expect(video.playsInline).toBe(BANNER_VIDEO_ATTRS.playsInline);
  expect(video.controls).toBe(BANNER_VIDEO_ATTRS.controls);
  expect(video.loop).toBe(BANNER_VIDEO_ATTRS.loop);
  expect(video.getAttribute("preload")).toBe(BANNER_VIDEO_ATTRS.preload);
  expect(screen.queryByRole("button")).toBeNull();
  expect(HTMLMediaElement.prototype.play).toHaveBeenCalled();
  await act(async () => {
    await Promise.resolve();
  });
  expect(video.style.opacity).toBe("1");
  fireEvent.error(video);
  expect(video.style.opacity).toBe("0");
  fireEvent.playing(video);
  expect(video.style.opacity).toBe("1");
});

it("unhappy path: video=false keeps still only", async () => {
  vi.useFakeTimers();
  stubWideMotion();
  stubIdleAsTimeout();
  const { container } = render(<HomeBannerArtwork video={false} />);
  await act(async () => {
    vi.runAllTimers();
  });
  expect(container.querySelector("video")).toBeNull();
  expect(container.querySelector("img")?.getAttribute("src")).toBe(BANNER_STILL_SRC);
});

it("unhappy path: reduced motion keeps still only, then plays when motion returns", async () => {
  vi.useFakeTimers();
  let matches = true;
  const listener: { change?: () => void } = {};
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("prefers-reduced-motion") ? matches : false,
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

it("happy path: narrow phone viewport still mounts the muted loop", async () => {
  vi.useFakeTimers();
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("max-width") ? true : query.includes("prefers-reduced-motion") ? false : false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  stubIdleAsTimeout();
  HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue(undefined);
  const { container } = render(<HomeBannerArtwork />);
  await act(async () => {
    vi.runAllTimers();
  });
  expect(container.querySelector("video")?.getAttribute("src")).toBe(BANNER_VIDEO_SRC);
  expect(container.querySelector("img")).toBeTruthy();
});

it("unhappy path: play() rejection leaves opacity on the still", async () => {
  vi.useFakeTimers();
  stubWideMotion();
  stubIdleAsTimeout();
  HTMLMediaElement.prototype.play = vi.fn().mockRejectedValue(new Error("autoplay blocked"));
  const { container } = render(<HomeBannerArtwork />);
  await act(async () => {
    vi.runAllTimers();
  });
  const video = container.querySelector("video")!;
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
  expect(video.style.opacity).toBe("0");
});
