// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FaqList } from "./faq";
import { AboutHelpTabs } from "./tabs";

vi.mock("@/app/about/support-requests", () => ({ SupportRequests: () => null }));
vi.mock("@/app/contact/actions", () => ({ submitContact: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

afterEach(() => {
  cleanup();
  window.history.replaceState({}, "", "/");
});

describe("member FAQs", () => {
  it("groups answers and keeps fraud guidance visible without opening a question", () => {
    render(<FaqList />);
    expect(screen.getAllByRole("heading", { level: 3 }).map((heading) => heading.textContent)).toEqual([
      "Getting your profile live",
      "Finding and connecting with matches",
      "Membership and profile limits",
      "Safety, verification and support",
    ]);
    const safety = screen.getByRole("complementary");
    expect(within(safety).getByText(/Never send money to a match/)).toBeTruthy();
    expect(within(safety).getByRole("link").getAttribute("href")).toBe("/community-rules");
  });

  it("distinguishes browsing from usage and explains what survives expiry", () => {
    render(<FaqList />);
    const membership = screen.getByRole("region", { name: "Membership and profile limits" });
    expect(within(membership).getByText(/Browsing alone does not count/)).toBeTruthy();
    expect(within(membership).getByText(/Accepted chats can stay open after expiry/)).toBeTruthy();
  });

  it("sends appeals to Verification and keeps document uploads out of Help", () => {
    render(<FaqList />);
    const verification = screen.getByText(/can I ask for another review/).closest("details")!;
    expect(within(verification).getByText(/you can withdraw it there/)).toBeTruthy();
    expect(within(verification).getByText("Open Verification").getAttribute("href")).toBe("/app/verification");
    expect(screen.getByText(/share the error message, not your document/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Your requests" }).getAttribute("href")).toBe("/about?tab=requests");
  });

  it("uses the shareable FAQ tab URL for visitors", () => {
    window.history.replaceState({}, "", "/about");
    const { rerender } = render(<AboutHelpTabs user={false} />);
    fireEvent.click(screen.getByRole("tab", { name: /FAQs/ }));
    expect(window.location.search).toBe("?tab=faq");
    // The App Router updates useSearchParams when native history changes.
    rerender(<AboutHelpTabs user={false} />);
    expect(screen.getByRole("tabpanel", { name: "FAQs" })).toBeTruthy();
  });

  it("supports arrow-key navigation between tabs", () => {
    render(<AboutHelpTabs user={false} />);
    const about = screen.getByRole("tab", { name: /About us/ });
    about.focus();
    fireEvent.keyDown(about, { key: "ArrowRight" });
    expect(document.activeElement).toBe(screen.getByRole("tab", { name: /Help & contact/ }));
  });

  it("returns visitors to their requests after Gmail sign-in", () => {
    window.history.replaceState({}, "", "/about?tab=requests");
    render(<AboutHelpTabs user={false} />);
    const href = screen.getByRole("link", { name: "Continue with Gmail" }).getAttribute("href")!;
    expect(new URL(href, window.location.origin).searchParams.get("next")).toBe("/about?tab=requests");
  });

  it("opens the profile review Help form and exposes request tracking next to it", () => {
    window.history.replaceState({}, "", "/about?tab=help&topic=profile");
    render(<AboutHelpTabs user />);
    expect(screen.getByRole<HTMLSelectElement>("combobox", { name: /What do you need/ }).value).toBe("profile");
    expect(screen.getByRole("link", { name: "Track a request" }).getAttribute("href")).toBe("/about?tab=requests");
  });
});
