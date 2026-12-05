// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FaqList } from "./faq";
import { AboutHelpTabs } from "./tabs";

vi.mock("@/app/login/google-button", () => ({ GoogleSignIn: () => null }));
vi.mock("@/app/about/support-requests", () => ({ SupportRequests: () => null }));
vi.mock("@/app/contact/contact-form", () => ({ ContactForm: () => null }));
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
});
