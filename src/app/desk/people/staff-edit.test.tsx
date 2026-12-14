// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getAuth: vi.fn(),
  ensureAppUser: vi.fn(),
  from: vi.fn(),
  profileSelect: vi.fn(),
  profileEq: vi.fn(),
  profileMaybe: vi.fn(),
  mediaSelect: vi.fn(),
  mediaEq: vi.fn(),
  mediaOrder: vi.fn(),
  ownerSelect: vi.fn(),
  ownerEq: vi.fn(),
  ownerMaybe: vi.fn(),
}));

vi.mock("@/lib/auth/session", () => ({
  getAuth: mocks.getAuth,
  ensureAppUser: mocks.ensureAppUser,
}));
vi.mock("@/lib/supabase/server", () => ({
  createServiceClient: () => ({ from: mocks.from }),
}));
vi.mock("@/app/app/profiles/profile-edit-screen", () => ({
  ProfileEditScreen: ({
    staffEdit,
    profile,
    cancelHref,
  }: {
    staffEdit?: boolean;
    profile: { id: string };
    cancelHref?: string;
  }) => (
    <div
      data-testid="staff-edit-screen"
      data-staff={String(!!staffEdit)}
      data-id={profile.id}
      data-cancel={cancelHref ?? ""}
    >
      Staff edit ready
    </div>
  ),
}));

import { StaffMemberEdit } from "./staff-edit";

afterEach(() => {
  cleanup();
});

beforeEach(() => {
  vi.resetAllMocks();
  mocks.getAuth.mockResolvedValue({
    supabase: { from: mocks.from },
    user: { id: "auth-1" },
  });
  mocks.ensureAppUser.mockResolvedValue({ id: "staff-1", role: "service", email: "staff@test" });
  mocks.from.mockImplementation((table: string) => {
    if (table === "profiles") return { select: mocks.profileSelect };
    if (table === "media") return { select: mocks.mediaSelect };
    if (table === "app_users") return { select: mocks.ownerSelect };
    return { select: vi.fn() };
  });
  mocks.profileSelect.mockReturnValue({ eq: mocks.profileEq });
  mocks.profileEq.mockReturnValue({ maybeSingle: mocks.profileMaybe });
  mocks.profileMaybe.mockResolvedValue({
    data: { id: "profile-1", created_by: "member-1", member_code: "MC-1" },
  });
  mocks.mediaSelect.mockReturnValue({ eq: mocks.mediaEq });
  mocks.mediaEq.mockReturnValue({ order: mocks.mediaOrder });
  mocks.mediaOrder.mockResolvedValue({ data: [] });
  mocks.ownerSelect.mockReturnValue({ eq: mocks.ownerEq });
  mocks.ownerEq.mockReturnValue({ maybeSingle: mocks.ownerMaybe });
  mocks.ownerMaybe.mockResolvedValue({ data: { id: "member-1", email: "member@test", role: "member" } });
});

describe("StaffMemberEdit", () => {
  it("happy: staff can open an ordinary member biodata editor", async () => {
    const ui = await StaffMemberEdit({ id: "profile-1", fileHref: "/desk/people?open=profile-1" });
    render(ui);
    expect(screen.getByTestId("staff-edit-screen").getAttribute("data-staff")).toBe("true");
    expect(screen.getByTestId("staff-edit-screen").getAttribute("data-cancel")).toBe("/desk/people?open=profile-1");
    expect(screen.getByText("Staff edit ready")).toBeTruthy();
  });

  it("unhappy: unsigned sessions stay locked out", async () => {
    mocks.getAuth.mockResolvedValueOnce({ supabase: null, user: null });
    const ui = await StaffMemberEdit({ id: "profile-1", fileHref: "/desk/people" });
    render(ui);
    expect(screen.getByText(/Sign in to edit this biodata/i)).toBeTruthy();
  });

  it("unhappy: members cannot use the desk editor", async () => {
    mocks.ensureAppUser.mockResolvedValueOnce({ id: "member-1", role: "member", email: "member@test" });
    const ui = await StaffMemberEdit({ id: "profile-1", fileHref: "/desk/people" });
    render(ui);
    expect(screen.getByText(/Staff only/i)).toBeTruthy();
  });

  it("unhappy: service staff cannot edit an admin-owned profile", async () => {
    mocks.ownerMaybe.mockResolvedValueOnce({ data: { id: "admin-2", email: "boss@test", role: "admin" } });
    const ui = await StaffMemberEdit({ id: "profile-1", fileHref: "/desk/people" });
    render(ui);
    expect(screen.getByText(/Admin profile/i)).toBeTruthy();
    expect(screen.queryByTestId("staff-edit-screen")).toBeNull();
  });

  it("edge: missing profile shows not found", async () => {
    mocks.profileMaybe
      .mockResolvedValueOnce({ data: null })
      .mockResolvedValueOnce({ data: null });
    const ui = await StaffMemberEdit({ id: "missing", fileHref: "/desk/people" });
    render(ui);
    expect(screen.getByText(/Not found/i)).toBeTruthy();
  });
});
