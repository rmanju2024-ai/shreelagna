// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const push = vi.fn();
const back = vi.fn();
const replace = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, back, replace }) }));
vi.mock("@/app/app/safety/actions", () => ({ blockProfile: vi.fn(), reportProfile: vi.fn() }));

import { BackLink } from "@/components/back-link";
import { PromoBubble } from "@/app/browse/promo-bubble";
import { SafetyFlash } from "@/app/browse/safety-flash";
import { SafetyProfileControl } from "@/app/app/safety/safety-profile-control";
import { blockProfile } from "@/app/app/safety/actions";

function setReferrer(value: string, length = 3) {
  Object.defineProperty(document, "referrer", { value, configurable: true });
  Object.defineProperty(window.history, "length", { value: length, configurable: true });
}

describe("profile safety and close behaviour", () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  beforeEach(() => {
    push.mockClear();
    back.mockClear();
    replace.mockClear();
    sessionStorage.clear();
  });

  it("goes back when there is history behind the overlay", () => {
    setReferrer(`${window.location.origin}/browse`);
    render(<BackLink fallback="/browse">Close</BackLink>);
    fireEvent.click(screen.getByText("Close"));
    expect(back).toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  });

  it("falls back to the list when there is no history", () => {
    setReferrer("", 1);
    render(<BackLink fallback="/browse">Close</BackLink>);
    fireEvent.click(screen.getByText("Close"));
    expect(back).not.toHaveBeenCalled();
    expect(replace).toHaveBeenCalledWith("/browse", { scroll: false });
    expect(push).not.toHaveBeenCalled();
  });

  it("uses the exact Discover results link regardless of browser history", () => {
    setReferrer("https://other.example/", 4);
    const href = "/browse/results?view=custom&city=Mysuru&page=3";
    render(<BackLink fallback={href}>Back to results</BackLink>);
    const link = screen.getByRole("link", { name: "Back to results" });
    const wasPrevented = vi.fn();
    document.addEventListener("click", (event) => {
      wasPrevented(event.defaultPrevented);
      event.preventDefault();
    }, { once: true });
    fireEvent.click(link);
    expect(link.getAttribute("href")).toBe(href);
    expect(wasPrevented).toHaveBeenCalledWith(false);
    expect(back).not.toHaveBeenCalled();
    expect(replace).not.toHaveBeenCalled();
  });

  it("asks before blocking and can be cancelled", () => {
    const { container } = render(<SafetyProfileControl profileId="p1" returnTo="/browse/p1" name="Asha" />);
    fireEvent.click(screen.getByText(/Block/));
    expect(screen.getByText(/Block Asha\?/)).toBeTruthy();
    expect(container.querySelector('input[name="profile_id"]')?.getAttribute("value")).toBe("p1");
    fireEvent.click(screen.getByText("Keep"));
    expect(screen.queryByText(/Block Asha\?/)).toBeNull();
  });

  it("report opens its own page", () => {
    render(<SafetyProfileControl profileId="p1" returnTo="/browse/p1" />);
    expect(screen.getByText(/Report/).getAttribute("href")).toBe("/browse/p1/report");
  });

  it("closes the confirm popup, shows a blocked message, then leaves the profile", async () => {
    vi.mocked(blockProfile).mockResolvedValue({ ok: true });
    const assign = vi.fn();
    vi.stubGlobal("location", { assign, reload: vi.fn() });
    vi.useFakeTimers();
    render(<SafetyProfileControl profileId="p1" returnTo="/browse/results?view=smart" name="Asha" />);
    fireEvent.click(screen.getByText(/Block/));
    await act(async () => {
      fireEvent.submit(screen.getByText("Yes, block").closest("form")!);
    });
    expect(screen.queryByText(/Block Asha\?/)).toBeNull();
    expect(screen.getByRole("status").textContent).toMatch(/blocked/i);
    act(() => {
      vi.advanceTimersByTime(1200);
    });
    expect(assign).toHaveBeenCalledWith("/browse/results?view=smart&safety=blocked");
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("never reloads the blocked profile URL after a successful block", async () => {
    vi.mocked(blockProfile).mockResolvedValue({ ok: true });
    const assign = vi.fn();
    vi.stubGlobal("location", { assign, reload: vi.fn() });
    vi.useFakeTimers();
    render(<SafetyProfileControl profileId="p1" returnTo="/browse/p1" name="Asha" />);
    fireEvent.click(screen.getByText(/Block/));
    await act(async () => {
      fireEvent.submit(screen.getByText("Yes, block").closest("form")!);
    });
    act(() => {
      vi.advanceTimersByTime(1200);
    });
    expect(assign).toHaveBeenCalledWith("/browse?safety=blocked");
    expect(window.location.reload).not.toHaveBeenCalled();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("shows feedback after blocking or reporting", () => {
    const { rerender } = render(<SafetyFlash code="blocked" />);
    expect(screen.getByRole("status").textContent).toMatch(/blocked/i);
    rerender(<SafetyFlash code="reported" />);
    expect(screen.getByRole("status").textContent).toMatch(/report/i);
    rerender(<SafetyFlash code="nope" />);
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("promo bubble opens, closes and stays closed for the session", () => {
    vi.useFakeTimers();
    const { unmount } = render(<PromoBubble name="Asha" />);
    expect(screen.queryByLabelText("Premium offer")).toBeNull();
    act(() => {
      vi.advanceTimersByTime(4100);
    });
    expect(screen.getByText(/Asha could be your match/)).toBeTruthy();
    expect(screen.getByText("Unlock premium ✨").getAttribute("href")).toBe("/app/plans");
    fireEvent.click(screen.getByLabelText("Close"));
    expect(screen.queryByText(/could be your match/)).toBeNull();
    unmount();
    render(<PromoBubble name="Asha" />);
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.queryByLabelText("Premium offer")).toBeNull();
    vi.useRealTimers();
  });
});
