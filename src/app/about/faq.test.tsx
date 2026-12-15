// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FaqList } from "./faq";
import { AboutHelpTabs } from "./tabs";

const replace = vi.hoisted(() => vi.fn((href: string) => window.history.replaceState({}, "", href)));
vi.mock("@/app/about/support-requests", () => ({ SupportRequests: () => null }));
vi.mock("@/app/contact/actions", () => ({ submitContact: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: replace, replace }),
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

afterEach(() => {
  cleanup();
  replace.mockClear();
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

  it("keeps FAQ support links on the member Help hub", () => {
    render(<FaqList basePath="/app/help" />);
    expect(screen.getByRole("link", { name: "Your requests" }).getAttribute("href")).toBe("/app/help?tab=requests");
    expect(screen.getByRole("link", { name: "Contact Help" }).getAttribute("href")).toBe("/app/help?tab=help");
  });

  it("uses the shareable FAQ tab URL for visitors", () => {
    window.history.replaceState({}, "", "/about");
    const { rerender } = render(<AboutHelpTabs user={false} />);
    fireEvent.click(screen.getByRole("tab", { name: /FAQs/ }));
    expect(replace).toHaveBeenCalledWith("/about?tab=faq", { scroll: false });
    expect(window.location.search).toBe("?tab=faq");
    // The App Router re-renders with the new search parameters.
    rerender(<AboutHelpTabs user={false} />);
    expect(screen.getByRole("tabpanel", { name: "FAQs" })).toBeTruthy();
  });

  it("supports arrow-key navigation between tabs", () => {
    render(<AboutHelpTabs user={false} />);
    const about = screen.getByRole("tab", { name: /About us/ });
    about.focus();
    fireEvent.keyDown(about, { key: "ArrowRight" });
    expect(document.activeElement).toBe(screen.getByRole("tab", { name: /Support/ }));
  });

  it("returns visitors to their requests after Google sign-in", () => {
    window.history.replaceState({}, "", "/about?tab=requests");
    render(<AboutHelpTabs user={false} />);
    const href = screen.getByRole("link", { name: "Continue with Google" }).getAttribute("href")!;
    expect(new URL(href, window.location.origin).searchParams.get("next")).toBe("/about?tab=requests");
  });

  it("counts open requests on Support and switches to My requests inside it", () => {
    window.history.replaceState({}, "", "/about?tab=help");
    const row = { id: "open", created_at: "2026-11-14T06:00:00Z", enquiry_type: "general", message: "Note", replies: [] };
    render(<AboutHelpTabs user requests={[{ ...row, status: "new" }, { ...row, id: "done", status: "done" }]} />);
    expect(screen.getByRole("tab", { name: "Support (1 open)" })).toBeTruthy();
    fireEvent.click(screen.getByRole("link", { name: /My requests/ }));
    expect(replace).toHaveBeenCalledWith("/about?tab=requests", { scroll: false });
  });

  it("opens straight onto My requests for ?tab=requests links", () => {
    window.history.replaceState({}, "", "/about?tab=requests");
    render(<AboutHelpTabs user requests={[]} />);
    expect(screen.getByRole("tab", { name: /Support/ }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("link", { name: /My requests/ }).getAttribute("aria-current")).toBe("true");
    expect(screen.queryByRole("combobox", { name: /What do you need/ })).toBeNull();
  });

  it("switches member Help tabs without leaving the app shell", () => {
    window.history.replaceState({}, "", "/app/help");
    render(<AboutHelpTabs user basePath="/app/help" />);
    fireEvent.click(screen.getByRole("tab", { name: /FAQs/ }));
    expect(replace).toHaveBeenCalledWith("/app/help?tab=faq", { scroll: false });
  });

  it("opens the profile review Help form and exposes request tracking next to it", () => {
    window.history.replaceState({}, "", "/about?tab=help&topic=profile");
    render(<AboutHelpTabs user />);
    expect(screen.getByRole<HTMLSelectElement>("combobox", { name: /What do you need/ }).value).toBe("profile");
    expect(screen.getByRole("link", { name: /My requests/ }).getAttribute("href")).toBe("/about?tab=requests");
  });

  it("hides member request footer links for Desk logins on FAQs", () => {
    window.history.replaceState({}, "", "/about?tab=faq");
    render(<AboutHelpTabs user desk />);
    expect(screen.getByRole("heading", { name: "FAQs" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Contact Help" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Your requests" })).toBeNull();
  });

  it("routes Desk Help into the tickets board instead of the member form", () => {
    window.history.replaceState({}, "", "/about?tab=help");
    render(<AboutHelpTabs user desk />);
    expect(screen.getByRole("heading", { name: "How can we help?" })).toBeTruthy();
    expect(screen.getByText(/respond to member tickets in Desk/i)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Open Desk tickets" }).getAttribute("href")).toBe(
      "/desk/tickets?status=all",
    );
    expect(screen.queryByRole("combobox", { name: /What do you need/ })).toBeNull();
  });
});
