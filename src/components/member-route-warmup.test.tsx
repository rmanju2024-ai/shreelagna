// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemberRouteWarmup } from "./member-route-warmup";

const prefetch = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ prefetch, push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

afterEach(() => {
  cleanup();
  prefetch.mockClear();
  vi.useRealTimers();
});

describe("MemberRouteWarmup", () => {
  it("prefetches Discover and Inbox when signed in", () => {
    vi.useFakeTimers();
    render(<MemberRouteWarmup enabled />);
    vi.runAllTimers();
    expect(prefetch).toHaveBeenCalledWith("/");
    expect(prefetch).toHaveBeenCalledWith("/browse");
    expect(prefetch).toHaveBeenCalledWith("/browse?all=1&view=smart");
    expect(prefetch).toHaveBeenCalledWith("/app/interests");
    expect(prefetch).toHaveBeenCalledWith("/app/chat");
    expect(prefetch).toHaveBeenCalledWith("/app/alerts");
    expect(prefetch).toHaveBeenCalledWith("/app/account");
    expect(prefetch).toHaveBeenCalledWith("/app/help");
  });

  it("stays quiet when signed out", () => {
    vi.useFakeTimers();
    render(<MemberRouteWarmup enabled={false} />);
    vi.runAllTimers();
    expect(prefetch).not.toHaveBeenCalled();
  });
});
