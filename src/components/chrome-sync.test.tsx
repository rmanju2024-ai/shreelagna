// @vitest-environment jsdom

import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RESUME_REFRESH_DELAY_MS } from "@/lib/ui/resume-refresh";
import {
  CHROME_BADGE_REFRESH_MS,
  CHROME_LIVE_DEBOUNCE_MS,
  CHROME_LIVE_MIN_GAP_MS,
  ChromeSync,
} from "./chrome-sync";

const refresh = vi.fn();
const removeChannel = vi.fn();
const subscribe = vi.fn();
const on = vi.fn(function on(this: { handlers: Array<() => void> }, _event: string, _filter: unknown, handler: () => void) {
  this.handlers.push(handler);
  return this;
});
const channelApi = {
  handlers: [] as Array<() => void>,
  on,
  subscribe() {
    subscribe();
    return "subscribed";
  },
};

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
}));
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    channel: () => channelApi,
    removeChannel,
  }),
}));

afterEach(() => {
  cleanup();
  refresh.mockClear();
  removeChannel.mockClear();
  subscribe.mockClear();
  on.mockClear();
  channelApi.handlers = [];
});

describe("ChromeSync", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible", writable: true });
    Object.defineProperty(navigator, "onLine", { configurable: true, value: true });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("does not refresh the whole site 1.5s after a click", () => {
    render(<ChromeSync />);
    vi.advanceTimersByTime(1_500);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("quietly refreshes badges on the calm fallback interval", () => {
    render(<ChromeSync />);
    vi.advanceTimersByTime(CHROME_BADGE_REFRESH_MS);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("wakes on a notice event but does not refresh more often than the live gap", async () => {
    render(<ChromeSync />);
    await vi.waitFor(() => expect(subscribe).toHaveBeenCalled());
    channelApi.handlers[0]?.();
    vi.advanceTimersByTime(CHROME_LIVE_DEBOUNCE_MS);
    expect(refresh).toHaveBeenCalledTimes(1);

    channelApi.handlers[0]?.();
    vi.advanceTimersByTime(CHROME_LIVE_DEBOUNCE_MS);
    expect(refresh).toHaveBeenCalledTimes(1);

    channelApi.handlers[0]?.();
    vi.advanceTimersByTime(CHROME_LIVE_MIN_GAP_MS);
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it("waits briefly after a long lock before refreshing chrome", () => {
    render(<ChromeSync />);
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden", writable: true });
    document.dispatchEvent(new Event("visibilitychange"));
    vi.advanceTimersByTime(30_000);
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible", writable: true });
    document.dispatchEvent(new Event("visibilitychange"));
    expect(refresh).not.toHaveBeenCalled();
    vi.advanceTimersByTime(RESUME_REFRESH_DELAY_MS);
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});
