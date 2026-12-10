// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OpeningSplash } from "./opening-splash";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  document.documentElement.removeAttribute("data-opening");
  sessionStorage.clear();
});

beforeEach(() => {
  sessionStorage.clear();
  document.documentElement.removeAttribute("data-opening");
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query.includes("standalone") || query.includes("reduced"),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  });
});

describe("Opening splash", () => {
  it("happy: shows a short welcome once per installed-app session", async () => {
    vi.useFakeTimers();
    const { container } = render(<OpeningSplash />);
    expect(document.documentElement.dataset.opening).toBe("1");
    expect(container.querySelector(".opening-splash svg")).toBeTruthy();
    await act(async () => {
      vi.advanceTimersByTime(400);
    });
    expect(document.documentElement.dataset.opening).toBeUndefined();
    expect(sessionStorage.getItem("sl-opened")).toBe("1");
  });

  it("unhappy: does not block later opens in the same session", () => {
    sessionStorage.setItem("sl-opened", "1");
    document.documentElement.dataset.opening = "1";
    render(<OpeningSplash />);
    expect(document.documentElement.dataset.opening).toBeUndefined();
  });

  it("unhappy: skips entirely when not running as an installed app", () => {
    vi.mocked(window.matchMedia).mockImplementation((query: string) => ({
      matches: false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    } as unknown as MediaQueryList));
    document.documentElement.dataset.opening = "1";
    render(<OpeningSplash />);
    expect(document.documentElement.dataset.opening).toBeUndefined();
  });
});
