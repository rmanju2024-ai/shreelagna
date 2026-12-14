// @vitest-environment jsdom

import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SiteFooter } from "./site-chrome";

const auth = vi.hoisted(() => ({ getAuth: vi.fn(), ensureAppUser: vi.fn() }));
vi.mock("@/lib/auth/session", () => auth);

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

async function renderFooter() {
  render(await SiteFooter({ glass: true }));
  return within(screen.getByRole("navigation", { name: "Footer" }));
}

describe("site footer", () => {
  it("keeps About and Plans without duplicating top nav destinations", async () => {
    auth.getAuth.mockResolvedValue({ user: null, supabase: {} });
    const footer = await renderFooter();

    expect(footer.getAllByRole("heading").map((heading) => heading.textContent)).toEqual([
      "Explore", "Support", "Trust & Policies",
    ]);
    expect(footer.getAllByRole("link").map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
      ["About", "/about"],
      ["Sign in to view plans", "/login?next=/app/plans"],
      ["FAQs", "/about?tab=faq"],
      ["Contact support", "/about?tab=help"],
      ["Your Requests", "/about?tab=requests"],
      ["care.marriageconnect@gmail.com", "mailto:care.marriageconnect@gmail.com"],
      ["Community Rules & Safety", "/community-rules"],
      ["Terms of Use", "/terms"],
      ["Privacy Policy", "/privacy"],
      ["Verification Standard", "/verification"],
      ["Refund Policy", "/refunds"],
    ]);
    expect(footer.queryByRole("link", { name: "Home" })).toBeNull();
    expect(footer.queryByRole("link", { name: "Discover" })).toBeNull();
    expect(footer.queryByRole("link", { name: "Inbox" })).toBeNull();
    expect(footer.queryByRole("link", { name: "Account" })).toBeNull();
    expect(screen.getByText("Bride profiles: 18+ · Groom profiles: 21+")).toBeTruthy();
    expect(screen.getByRole("link", { name: "UDYAM-KR-03-0776717" }).getAttribute("href")).toBe(
      "https://udyamregistration.gov.in",
    );
    expect(screen.getByText("MarriageConnect Matrimonial Service")).toBeTruthy();
    expect(screen.getByText(/Micro · Bengaluru, Karnataka/)).toBeTruthy();
    expect(screen.getByText("Bride profiles: 18+ · Groom profiles: 21+").closest(".site-footer-legal")).toBeTruthy();
    expect(screen.getByText("MarriageConnect Matrimonial Service").closest(".site-footer-legal")).toBeTruthy();
    expect(auth.ensureAppUser).not.toHaveBeenCalled();
  });

  it.each(["member", "service", "admin"])("shows the intended account links for %s", async (role) => {
    const user = { id: "local-user" };
    const supabase = {};
    auth.getAuth.mockResolvedValue({ user, supabase });
    auth.ensureAppUser.mockResolvedValue({ id: user.id, role });
    const footer = await renderFooter();

    expect(footer.getByRole("link", { name: "Plans" }).getAttribute("href")).toBe("/app/plans");
    expect(footer.queryByRole("link", { name: "Home" })).toBeNull();
    expect(footer.queryByRole("link", { name: "Discover" })).toBeNull();
    expect(footer.queryByRole("link", { name: "Inbox" })).toBeNull();
    expect(footer.queryByRole("link", { name: "Account" })).toBeNull();
    if (role === "member") {
      expect(footer.getByRole("link", { name: "About" }).getAttribute("href")).toBe("/app/help");
      expect(footer.getByRole("link", { name: "FAQs" }).getAttribute("href")).toBe("/app/help?tab=faq");
      expect(footer.getByRole("link", { name: "Contact support" }).getAttribute("href")).toBe("/app/help?tab=help");
      expect(footer.getByRole("link", { name: "Your Requests" }).getAttribute("href")).toBe("/app/help?tab=requests");
      expect(footer.queryByRole("link", { name: "Desk Tickets" })).toBeNull();
    } else {
      expect(footer.queryByRole("link", { name: "Your Requests" })).toBeNull();
      expect(footer.queryByRole("link", { name: "Contact support" })).toBeNull();
      expect(footer.getByRole("link", { name: "Desk Tickets" }).getAttribute("href")).toBe("/desk/tickets?status=all");
    }
    expect(auth.ensureAppUser).toHaveBeenCalledExactlyOnceWith(supabase, user);
  });

  it("does not show member-only links when a signed-in role cannot be resolved", async () => {
    auth.getAuth.mockResolvedValue({ user: { id: "local-user" }, supabase: {} });
    auth.ensureAppUser.mockResolvedValue(null);
    const footer = await renderFooter();

    expect(footer.queryByRole("link", { name: "Inbox" })).toBeNull();
    expect(footer.queryByRole("link", { name: "Account" })).toBeNull();
    expect(footer.getByRole("link", { name: "Your Requests" }).getAttribute("href")).toBe("/app/help?tab=requests");
  });
});
