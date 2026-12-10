// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  shortlist: vi.fn(),
  working: { id: "mine", listed: [{ id: "mine", status: "active" as string | null }] },
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ back: vi.fn(), replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
  redirect: vi.fn(),
}));
vi.mock("@/lib/auth/session", () => ({
  getAuth: async () => ({ supabase: { from: mocks.from }, user: { id: "owner" } }),
  ensureAppUser: async () => ({ id: "owner", role: "member" }),
}));
vi.mock("@/lib/profile/member-surface", () => ({ redirectHouseFromMemberSurface: async () => {} }));
vi.mock("@/lib/profile/working-profile", () => ({
  requireWorkingProfile: async () => mocks.working,
}));
vi.mock("@/components/chrome-layout", () => ({ InnerShell: ({ children }: { children: React.ReactNode }) => <main>{children}</main> }));
vi.mock("@/lib/supabase/server", () => ({ createServiceClient: () => null }));
vi.mock("@/app/app/shortlist/shortlist-data", () => ({ loadShortlist: mocks.shortlist }));
vi.mock("@/app/app/shortlist/actions", () => ({ removeShortlistedProfile: vi.fn() }));
vi.mock("./actions", () => ({ unblockProfile: vi.fn() }));

import BlockedProfilesPage from "@/app/app/blocked/page";
import ShortlistPage from "@/app/app/shortlist/page";
import SafetyPage from "./page";

const searchParams = Promise.resolve({});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  mocks.working = { id: "mine", listed: [{ id: "mine", status: "active" }] };
});

describe("linked Account Hub pages", () => {
  it("shows a real shortlist empty state and a return to the hub", async () => {
    mocks.shortlist.mockResolvedValue({ ids: [], profiles: new Map(), photos: new Map(), failed: false });
    render(await ShortlistPage({ searchParams }));
    expect(screen.getByText(/No shortlisted profiles yet/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Open Discover" }).getAttribute("href")).toBe("/browse");
    expect(screen.getByRole("link", { name: /^Close$/ }).getAttribute("href")).toBe("/app/account");
    expect(screen.getAllByRole("main")).toHaveLength(1);
  });

  it("keeps unavailable shortlist saves removable without giving them a detail link", async () => {
    mocks.shortlist.mockResolvedValue({ ids: ["unavailable"], profiles: new Map(), photos: new Map(), failed: true });
    render(await ShortlistPage({ searchParams }));
    expect(screen.getByRole("status").textContent).toContain("could not load");
    expect(screen.queryByRole("link", { name: "Profile unavailable" })).toBeNull();
    expect(screen.getByRole("button", { name: "Remove Profile unavailable from shortlist" })).toBeTruthy();
  });

  it("keeps blocked profile cards to a name and unblock action", async () => {
    mocks.from.mockImplementation((table: string) => {
      const query = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        order: vi.fn().mockReturnThis(),
        range: vi.fn().mockReturnThis(),
        in: vi.fn().mockResolvedValue({ data: [{ id: "target", subject_full_name: "Asha Family" }] }),
        then(resolve: (result: unknown) => void) {
          expect(table).toBe("member_blocks");
          resolve({ data: [{ blocked_profile_id: "target" }] });
        },
      };
      return query;
    });
    render(await BlockedProfilesPage({ searchParams }));
    expect(screen.getByText("Asha")).toBeTruthy();
    expect(screen.queryByRole("link", { name: /Asha/ })).toBeNull();
    expect(screen.queryByRole("img")).toBeNull();
    expect(screen.getByRole("button", { name: "Unblock Asha" })).toBeTruthy();
  });

  it("distinguishes a report history failure from having no reports", async () => {
    mocks.from.mockReturnValue({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue({ error: { code: "XX000" } }),
    });
    render(await SafetyPage({ searchParams }));
    expect(screen.getByRole("status").textContent).toContain("Your reports could not load.");
    expect(screen.queryByText("You have not sent a report.")).toBeNull();
    expect(screen.getByRole("link", { name: "Blocked profiles" }).getAttribute("href")).toBe("/app/blocked");
  });

  it("locks shortlist, blocked, and safety pages after Marriage fixed or Closed", async () => {
    for (const [status, title, secondary] of [
      ["married", "Marriage fixed", "Account"],
      ["banned", "Closed", "Help & support"],
    ] as const) {
      mocks.working = { id: "mine", listed: [{ id: "mine", status }] };
      for (const page of [
        await ShortlistPage({ searchParams }),
        await BlockedProfilesPage({ searchParams }),
        await SafetyPage({ searchParams }),
      ]) {
        cleanup();
        render(page);
        expect(screen.getByRole("heading", { name: title })).toBeTruthy();
        expect(screen.getByRole("link", { name: "Back to Home" }).getAttribute("href")).toBe("/app");
        expect(screen.getByRole("link", { name: secondary })).toBeTruthy();
        expect(screen.queryByRole("link", { name: "Open Discover" })).toBeNull();
      }
    }
  });
});
