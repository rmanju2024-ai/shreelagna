// @vitest-environment jsdom

import type { ReactNode } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SALE_PLANS } from "@/lib/membership/catalog";
import type { Membership } from "@/lib/membership/access";
import PlansPage from "./page";

const mocks = vi.hoisted(() => ({
  db: { from: vi.fn() },
  appUser: vi.fn(),
  list: vi.fn(),
  access: vi.fn(),
  quota: vi.fn(),
  pending: vi.fn(),
  fetchPlans: vi.fn(),
}));

vi.mock("@/lib/auth/session", () => ({
  getAuth: async () => ({ supabase: mocks.db, user: { id: "owner" } }),
  ensureAppUser: mocks.appUser,
}));
vi.mock("@/lib/supabase/server", () => ({ createServiceClient: () => null }));
vi.mock("@/lib/profile/own-profile", () => ({ listOwnProfiles: mocks.list }));
vi.mock("@/lib/membership/load", () => ({
  loadMembership: mocks.access,
  loadInterestQuota: mocks.quota,
  fetchPendingPlanCode: mocks.pending,
  fetchPlans: mocks.fetchPlans,
}));
vi.mock("@/components/chrome-layout", () => ({ InnerShell: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock("./actions", () => ({ requestPlan: vi.fn() }));

const expired: Membership = {
  kind: "none", label: "Licence ended", live: false, lapsed: true, until: new Date("2026-01-02T00:00:00Z"),
  daysLeft: 0, planCode: "gold",
};

beforeEach(() => {
  vi.resetAllMocks();
  mocks.appUser.mockResolvedValue({ id: "owner", role: "member", active_profile_id: "one" });
  mocks.list.mockResolvedValue([{ id: "one", subject_full_name: "Priya" }, { id: "two", subject_full_name: "Asha" }]);
  mocks.access.mockResolvedValue(expired);
  mocks.fetchPlans.mockResolvedValue(SALE_PLANS);
  mocks.pending.mockResolvedValue(null);
});
afterEach(cleanup);

describe("Plans page", () => {
  it("shows which profile is renewing and never presents expired usage or add-ons as live", async () => {
    render(await PlansPage({ searchParams: Promise.resolve({}) }));
    expect(screen.getByText("Priya")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Switch profile" }).getAttribute("href")).toBe("/?pick=1");
    const renew = screen.getByRole("button", { name: "Renew Gold" });
    expect(renew.closest("form")?.querySelector('input[name="profile"]')?.getAttribute("value")).toBe("one");
    expect(screen.getByText("Ended on 2 Jan 2026")).toBeTruthy();
    expect(screen.queryByText("Active")).toBeNull();
    expect(screen.queryByRole("button", { name: /Five more/ })).toBeNull();
    expect(mocks.quota).not.toHaveBeenCalled();
    expect(mocks.db.from).not.toHaveBeenCalled();
  });

  it("shows the saved pending state without offering to resend the same request", async () => {
    mocks.pending.mockResolvedValue("gold");
    render(await PlansPage({ searchParams: Promise.resolve({}) }));
    expect(screen.getByRole("status").textContent).toMatch(/Gold requested.*replaces this pending request/);
    expect(screen.getByText("Request pending")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Renew Gold" })).toBeNull();
    expect(screen.getByRole("button", { name: "Request Silver" })).toBeTruthy();
  });

  it("explains how to choose a profile without offering any request buttons", async () => {
    mocks.appUser.mockResolvedValue({ id: "owner", role: "member", active_profile_id: null });
    render(await PlansPage({ searchParams: Promise.resolve({}) }));
    expect(screen.getByRole("link", { name: "Choose a profile" })).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
    expect(mocks.pending).toHaveBeenCalledWith(mocks.db, "owner", null, { throwOnError: true });
  });
});
