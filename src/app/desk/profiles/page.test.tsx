// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const requireDesk = vi.hoisted(() => vi.fn());
const fetchAdminUserIds = vi.hoisted(() => vi.fn());
const cachedStaffRoster = vi.hoisted(() => vi.fn());
const createServiceClient = vi.hoisted(() => vi.fn());
const loadMediaQueue = vi.hoisted(() =>
  vi.fn(async () => ({ loaded: true, rows: [], hasCursor: false, previous: null, next: null })),
);

vi.mock("@/lib/desk/access", () => ({
  requireDesk,
  canReviewMemberProfile: () => true,
}));

vi.mock("@/lib/desk/admin-ids", () => ({
  fetchAdminUserIds,
  staffAdminFilterFailed: (adminIds: Set<string> | null, isAdmin: boolean) => !isAdmin && adminIds == null,
}));

vi.mock("@/lib/desk/cached", () => ({
  cachedStaffRoster,
}));

vi.mock("@/lib/supabase/server", () => ({
  createServiceClient,
}));

vi.mock("@/app/desk/media/queue", () => ({
  loadMediaQueue,
}));

vi.mock("@/app/desk/profiles/profile-review-board", () => ({
  ProfileReviewBoard: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="review-board">{children}</div>
  ),
}));

// Keep the page import light under a contended full suite.
vi.mock("@/app/browse/browse-profile-view", () => ({ BrowseProfileView: () => null }));
vi.mock("@/app/desk/people/desk-peek", () => ({
  DeskPeek: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/app/desk/people/inbox-preview", () => ({ StaffInboxPreview: () => null }));
vi.mock("@/app/desk/people/member-dossier", () => ({ MemberDossier: () => null }));
vi.mock("@/app/desk/people/profile-change-log", () => ({ ProfileChangeLog: () => null }));
vi.mock("@/app/desk/people/staff-edit", () => ({ StaffMemberEdit: () => null }));
vi.mock("@/app/desk/media/review-controls", () => ({
  MediaReviewControls: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  MediaReviewForm: () => null,
}));
vi.mock("@/app/desk/desk-lane", () => ({
  DeskLane: () => <nav aria-label="Profile queues" />,
}));
vi.mock("@/app/desk/desk-pager", () => ({
  DeskPager: () => <nav aria-label="Pages" />,
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/desk/profiles",
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  redirect: vi.fn(),
}));

vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a>,
}));

import Page from "./page";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function chain(result: { data?: unknown; count?: number; error?: unknown | null } = { data: [], count: 0, error: null }) {
  const api: Record<string, unknown> = {};
  const methods = ["select", "eq", "or", "order", "range", "not", "in", "maybeSingle"];
  for (const name of methods) {
    api[name] = vi.fn(() => api);
  }
  api.then = (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) =>
    Promise.resolve(result).then(resolve, reject);
  return api;
}

describe("Desk profiles page", () => {
  beforeEach(() => {
    requireDesk.mockResolvedValue({
      allowed: true,
      admin: false,
      me: { id: "staff-1", role: "service", email: "staff@test" },
      supabase: { from: vi.fn(() => chain()) },
    });
    fetchAdminUserIds.mockResolvedValue(new Set(["admin-1"]));
    cachedStaffRoster.mockResolvedValue([{ id: "staff-1", email: "staff@test", display_name: "Staff" }]);
    createServiceClient.mockReturnValue(null);
    loadMediaQueue.mockResolvedValue({ loaded: true, rows: [], hasCursor: false, previous: null, next: null });
  });

  it("happy: staff queue renders without crashing", async () => {
    const rows = [
      {
        id: "p1",
        member_code: "MC-KA-F-1",
        subject_full_name: "Asha",
        status: "pending_review",
        created_by: "member-1",
        created_at: "2026-01-01T00:00:00Z",
        updated_at: "2026-01-02T00:00:00Z",
        assigned_to: null,
      },
    ];
    requireDesk.mockResolvedValue({
      allowed: true,
      admin: false,
      me: { id: "staff-1", role: "service", email: "staff@test" },
      supabase: { from: vi.fn(() => chain({ data: rows, count: 1, error: null })) },
    });
    const ui = await Page({ searchParams: Promise.resolve({}) });
    render(ui);
    expect(screen.getAllByRole("heading", { name: "Queue" }).length).toBeGreaterThan(0);
    expect(screen.getByTestId("review-board")).toBeTruthy();
    expect(screen.queryByText(/could not load/i)).toBeNull();
  });

  it("unhappy: role-filter / list failures soft-fail instead of error boundary", async () => {
    fetchAdminUserIds.mockResolvedValueOnce(null);
    requireDesk.mockResolvedValue({
      allowed: true,
      admin: false,
      me: { id: "staff-1", role: "service", email: "staff@test" },
      supabase: {
        from: vi.fn(() => {
          throw new Error("db exploded");
        }),
      },
    });
    const ui = await Page({ searchParams: Promise.resolve({}) });
    render(ui);
    expect(screen.getAllByRole("heading", { name: "Queue" }).length).toBeGreaterThan(0);
    expect(screen.getByRole("status").textContent).toMatch(/could not load the review queue/i);
    expect(screen.queryByText(/this desk view could not load/i)).toBeNull();
  });

  it("unhappy: empty admin-id set still loads the queue shell", async () => {
    fetchAdminUserIds.mockResolvedValue(new Set());
    const ui = await Page({ searchParams: Promise.resolve({ status: "pending_review" }) });
    render(ui);
    expect(screen.getAllByRole("heading", { name: "Queue" }).length).toBeGreaterThan(0);
    expect(screen.getByText(/none in this status/i)).toBeTruthy();
  });

  it("unhappy: fail-closed admin roster does not list profiles", async () => {
    fetchAdminUserIds.mockResolvedValueOnce(null);
    const ui = await Page({ searchParams: Promise.resolve({}) });
    render(ui);
    expect(screen.getByRole("status").textContent).toMatch(/could not load the review queue/i);
    expect(screen.queryByTestId("review-board")).toBeNull();
  });

  it("unhappy: uploads queue throw soft-fails instead of error boundary", async () => {
    loadMediaQueue.mockRejectedValueOnce(new Error("media down"));
    const ui = await Page({ searchParams: Promise.resolve({ status: "uploads" }) });
    render(ui);
    expect(screen.getByRole("heading", { name: "Uploads" })).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toMatch(/could not load the media queue/i);
    expect(screen.queryByText(/this desk view could not load/i)).toBeNull();
  });

  it("unhappy: broken roster payload still renders queue chrome", async () => {
    cachedStaffRoster.mockResolvedValueOnce(null as never);
    fetchAdminUserIds.mockResolvedValueOnce("nope" as never);
    const ui = await Page({ searchParams: Promise.resolve({}) });
    render(ui);
    expect(screen.getAllByRole("heading", { name: "Queue" }).length).toBeGreaterThan(0);
    expect(screen.queryByText(/this desk view could not load/i)).toBeNull();
  });
});
