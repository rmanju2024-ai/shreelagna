// @vitest-environment jsdom

import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AccountHubBody } from "./page";
import { InnerShell as PageShell } from "@/components/chrome-layout";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  account: vi.fn(),
  from: vi.fn(),
  select: vi.fn(),
  eq: vi.fn(),
  requests: vi.fn(),
  membership: vi.fn(),
  pending: vi.fn(),
  catalog: vi.fn(),
  quota: vi.fn(),
}));
vi.mock("@/lib/auth/session", () => ({ getAuth: mocks.auth, ensureAppUser: mocks.account }));
vi.mock("@/lib/supabase/server", () => ({ createServiceClient: () => null }));
vi.mock("@/lib/desk/member-requests", () => ({ loadMemberSupportRequests: mocks.requests }));
vi.mock("@/lib/membership/load", () => ({
  loadMembership: mocks.membership,
  fetchPendingPlanCode: mocks.pending,
  fetchPlanByCode: mocks.catalog,
  loadInterestQuota: mocks.quota,
}));
vi.mock("@/components/chrome-layout", () => ({
  InnerShell: ({ children }: { children: React.ReactNode }) => <main>{children}</main>,
}));

const first = { id: "first", subject_full_name: "First Example", surname: "Example", created_at: "2026-10-01" };
const second = { id: "second", subject_full_name: "Second Example", surname: "Example", created_at: "2026-11-01" };
const member = { id: "family", role: "member", display_name: "Account Holder", active_profile_id: null };
const db = { from: mocks.from };
const ended = { kind: "none", live: false, lapsed: true, label: "Licence ended", daysLeft: 0, until: new Date("2026-12-01T10:00:00Z") };

beforeEach(() => {
  vi.resetAllMocks();
  mocks.auth.mockResolvedValue({ supabase: db, user: { id: member.id } });
  mocks.account.mockResolvedValue(member);
  mocks.from.mockReturnValue({ select: mocks.select });
  mocks.select.mockReturnValue({ eq: mocks.eq });
  mocks.eq.mockResolvedValue({ data: [], error: null });
  mocks.requests.mockResolvedValue([{ status: "new" }, { status: "done" }]);
  mocks.membership.mockResolvedValue(ended);
  mocks.pending.mockResolvedValue(null);
  mocks.catalog.mockResolvedValue([]);
});
afterEach(cleanup);

describe("Account Hub", () => {
  it("offers profile creation but keeps help and existing requests available without a profile", async () => {
    render(<PageShell>{await AccountHubBody()}</PageShell>);
    expect(screen.getAllByRole("main")).toHaveLength(1);
    expect(screen.getByRole("link", { name: /Create a profile/ }).getAttribute("href")).toBe("/app/profiles/new?from=account");
    const request = screen.getByRole("link", { name: /Your requests.*1 open request/ });
    expect(request.getAttribute("href")).toBe("/app/help?tab=requests");
    expect(screen.queryByText("Account Holder")).toBeNull();
    expect(mocks.eq).toHaveBeenCalledExactlyOnceWith("created_by", member.id);
    expect(mocks.requests).toHaveBeenCalledExactlyOnceWith(db, false);
    expect(mocks.pending).not.toHaveBeenCalled();
    expect(mocks.membership).not.toHaveBeenCalled();
  });

  it("asks the family to choose instead of showing the wrong profile or pending plan", async () => {
    mocks.eq.mockResolvedValue({ data: [first, second], error: null });
    render(<PageShell>{await AccountHubBody()}</PageShell>);
    expect(screen.getByRole("link", { name: /Choose a profile/ }).getAttribute("href")).toBe("/?pick=1");
    expect(screen.queryByText("First Example")).toBeNull();
    expect(mocks.pending).not.toHaveBeenCalled();
    expect(mocks.quota).not.toHaveBeenCalled();
  });

  it("uses only the selected profile for membership, and never shows expired usage", async () => {
    mocks.account.mockResolvedValue({ ...member, active_profile_id: second.id });
    mocks.eq.mockResolvedValue({ data: [first, second], error: null });
    render(<PageShell>{await AccountHubBody()}</PageShell>);
    expect(screen.getByRole("link", { name: /Second Example.*Switch profile/ }).getAttribute("href")).toBe("/?pick=1");
    const summary = within(screen.getByLabelText("Account overview"));
    expect(summary.getByText("Expired on")).toBeTruthy();
    expect(summary.queryByText("Profiles used")).toBeNull();
    expect(mocks.membership).toHaveBeenCalledExactlyOnceWith(
      db,
      expect.objectContaining({ id: member.id }),
      expect.objectContaining({ id: second.id }),
    );
    expect(mocks.pending).toHaveBeenCalledExactlyOnceWith(db, member.id, second.id, { throwOnError: true });
    expect(mocks.quota).not.toHaveBeenCalled();
  });

  it("uses the only owned profile even before it is saved as selected", async () => {
    mocks.eq.mockResolvedValue({ data: [first], error: null });
    mocks.membership.mockResolvedValue({ ...ended, kind: "welcome", live: true, lapsed: false, daysLeft: 22 });
    mocks.quota.mockResolvedValue({ used: 4, limit: 20 });
    render(<PageShell>{await AccountHubBody()}</PageShell>);
    expect(screen.getByText("First Example")).toBeTruthy();
    expect(screen.getByText("4 of 20")).toBeTruthy();
    expect(screen.getByText(/reveal contact details or send interest/)).toBeTruthy();
    expect(mocks.quota).toHaveBeenCalledExactlyOnceWith(db, member, expect.anything(), [first.id]);
  });

  it("does not mistake a failed profile query for an empty account", async () => {
    mocks.eq.mockResolvedValue({ data: null, error: { code: "503" } });
    render(<PageShell>{await AccountHubBody()}</PageShell>);
    expect(screen.getByRole("status").textContent).toContain("Couldn’t load all your profile and membership details");
    expect(screen.queryByRole("link", { name: /Create a profile/ })).toBeNull();
  });

  it("keeps the hub usable when the pending membership query fails", async () => {
    mocks.eq.mockResolvedValue({ data: [first], error: null });
    mocks.pending.mockRejectedValue(new Error("Unavailable"));
    render(<PageShell>{await AccountHubBody()}</PageShell>);
    expect(screen.getByText("First Example")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain("Refresh to try again");
    expect(screen.getByRole("link", { name: /Privacy controls/ })).toBeTruthy();
  });

  it("routes staff to desk plans without querying member profiles or activity", async () => {
    mocks.account.mockResolvedValue({ ...member, role: "service" });
    mocks.membership.mockResolvedValue({ ...ended, kind: "house", live: true, lapsed: false, label: "Staff house access", until: null });
    render(<PageShell>{await AccountHubBody()}</PageShell>);
    expect(screen.getByRole("link", { name: /Open plans in Desk/ }).getAttribute("href")).toBe("/desk/plans");
    expect(screen.queryByText("Profiles used")).toBeNull();
    expect(mocks.from).not.toHaveBeenCalled();
    expect(mocks.requests).not.toHaveBeenCalled();
  });
});
