// @vitest-environment jsdom

import { createClient } from "@supabase/supabase-js";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HomeProfilesBoard } from "./home-profiles-board";

const mocks = vi.hoisted(() => ({
  getAuth: vi.fn(),
  ensureAppUser: vi.fn(),
  listOwnProfiles: vi.fn(),
  parkHouseProfiles: vi.fn(),
}));
vi.mock("@/lib/auth/session", () => ({ getAuth: mocks.getAuth, ensureAppUser: mocks.ensureAppUser }));
vi.mock("@/lib/profile/own-profile", () => ({ listOwnProfiles: mocks.listOwnProfiles }));
vi.mock("@/lib/profile/house-account", () => ({ parkHouseProfiles: mocks.parkHouseProfiles }));
vi.mock("@/lib/supabase/server", () => ({ createServiceClient: () => null }));
vi.mock("@/app/app/profiles/actions", () => ({
  setActiveProfile: vi.fn(),
  syncOwnDraftReviewStatus: vi.fn(async () => null),
  refreshProfileCompleteness: vi.fn(),
}));
vi.mock("@/components/home/note-watch", () => ({ NoteWatch: () => null }));
vi.mock("@/components/home/banner-greeting", () => ({ BannerGreeting: () => null }));
vi.mock("@/components/safety/member-safety-brief", () => ({ MemberSafetyBrief: () => null }));
vi.mock("@/app/app/profiles/clear-note", () => ({ dismissHomeNotice: vi.fn() }));
vi.mock("@/lib/notify/house-notice", () => ({ recordCollapsibleNotice: vi.fn(), recordStaffReviewNotice: vi.fn() }));
vi.mock("next/server", () => ({ after: vi.fn() }));

const memberId = "00000000-0000-0000-0000-000000000001";
const profileId = "00000000-0000-0000-0000-000000000002";
const noticeId = "00000000-0000-0000-0000-000000000003";
const expertNote = "Your profile is ready for review.";
const db = createClient("https://home-fixture.invalid", "fixture-key", { global: {
  fetch: async (input) => {
    const url = new URL(String(input));
    if (url.pathname.endsWith("/notices")) {
      return Response.json([{ id: noticeId, for_profile_id: profileId, body: "Renew your plan." }]);
    }
    if (url.pathname.endsWith("/profiles")) {
      return Response.json([{
        id: profileId,
        hide_photo_until_accept: false,
        is_complete: true,
        phone_otp_verified_at: "2026-01-01",
        trust_review_note: expertNote,
      }]);
    }
    return Response.json([]);
  },
} });

beforeEach(() => {
  vi.resetAllMocks();
  mocks.getAuth.mockResolvedValue({ supabase: db, user: { id: memberId } });
  mocks.ensureAppUser.mockResolvedValue({ id: memberId, role: "member", active_profile_id: profileId });
  mocks.listOwnProfiles.mockResolvedValue([{ id: profileId, subject_full_name: "Test Member", status: "active" }]);
});
afterEach(cleanup);

describe("signed-in Home", () => {
  it("binds the renewal notice ID and expert-note snapshot to their own dismiss buttons", async () => {
    render(await HomeProfilesBoard({}));
    const notices = within(screen.getByRole("region", { name: "Important notice" }));
    const renewal = new FormData(notices.getByRole("button", { name: "Okay renewal reminder" }).closest("form")!);
    const expert = new FormData(notices.getByRole("button", { name: "Okay expert note" }).closest("form")!);
    expect([renewal.get("kind"), renewal.get("id"), renewal.get("note")]).toEqual(["renewal", noticeId, null]);
    expect([expert.get("kind"), expert.get("id"), expert.get("note")]).toEqual(["expert", profileId, expertNote]);
    expect(notices.queryByRole("link", { name: "Finish now" })).toBeNull();
    expect(notices.getByRole("link", { name: "View plans" }).getAttribute("href")).toBe("/app/plans");
  });

  it("does not mistake a profile lookup failure for a new account", async () => {
    mocks.listOwnProfiles.mockRejectedValueOnce(new Error("Unavailable"));
    render(await HomeProfilesBoard({}));
    expect(mocks.listOwnProfiles).toHaveBeenCalledWith(db, memberId, { throwOnError: true });
    expect(screen.getByText("Home could not open just now.")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Create your first profile" })).toBeNull();
  });

  it("shows a Marriage fixed home notice when the working profile is married", async () => {
    mocks.listOwnProfiles.mockResolvedValueOnce([
      { id: profileId, subject_full_name: "Test Member", status: "married", member_code: "TM1" },
    ]);
    render(await HomeProfilesBoard({}));
    const notices = within(screen.getByRole("region", { name: "Important notice" }));
    expect(
      notices.getByText((_, node) =>
        Boolean(node?.classList.contains("home-important-who") && node.textContent?.includes("TM1")),
      ).textContent,
    ).toMatch(/Test\s+[—-]\s+TM1/);
    expect(notices.getByText("Marriage fixed")).toBeTruthy();
    expect(notices.getByText(/Matching is closed/i)).toBeTruthy();
    expect(notices.queryByRole("link", { name: "Open profile" })).toBeNull();
    expect(notices.queryByRole("link", { name: "Switch profile" })).toBeNull();
    expect(notices.queryByRole("link", { name: "Finish now" })).toBeNull();
  });

  it("shows a Closed home notice when staff closed the working profile", async () => {
    mocks.listOwnProfiles.mockResolvedValueOnce([
      { id: profileId, subject_full_name: "Test Member", status: "banned", member_code: "TM1" },
    ]);
    render(await HomeProfilesBoard({}));
    const notices = within(screen.getByRole("region", { name: "Important notice" }));
    expect(
      notices.getByText((_, node) =>
        Boolean(node?.classList.contains("home-important-who") && node.textContent?.includes("TM1")),
      ).textContent,
    ).toMatch(/Test\s+[—-]\s+TM1/);
    expect(notices.getByText("Closed")).toBeTruthy();
    expect(notices.getByText(/Staff closed this profile/i)).toBeTruthy();
    expect(notices.getByRole("link", { name: "Help & support" }).getAttribute("href")).toBe("/app/help?tab=help");
    expect(notices.queryByRole("link", { name: "Open profile" })).toBeNull();
    expect(notices.queryByRole("link", { name: "Finish now" })).toBeNull();
  });

  it("opens the first-profile gate when the account has no listings yet", async () => {
    mocks.listOwnProfiles.mockResolvedValueOnce([]);
    render(await HomeProfilesBoard({}));
    expect(screen.getByRole("region", { name: "Start with a profile" })).toBeTruthy();
    expect(screen.getByRole("link", { name: /Create your first profile/i }).getAttribute("href")).toBe(
      "/app/profiles/new",
    );
    expect(screen.queryByText("Home could not open just now.")).toBeNull();
  });

  it("parks desk logins instead of showing member profile cards", async () => {
    mocks.ensureAppUser.mockResolvedValueOnce({ id: memberId, role: "service", active_profile_id: profileId });
    mocks.parkHouseProfiles.mockResolvedValueOnce(undefined);
    render(await HomeProfilesBoard({}));
    expect(mocks.parkHouseProfiles).toHaveBeenCalledWith(db, memberId, "service");
    expect(mocks.listOwnProfiles).not.toHaveBeenCalled();
    expect(screen.getByRole("heading", { name: "Staff login" })).toBeTruthy();
    expect(screen.getByText(/No profile on this Google account/i)).toBeTruthy();
  });

  it("rethrows Next navigation errors instead of the soft Home failure card", async () => {
    mocks.listOwnProfiles.mockRejectedValueOnce(
      Object.assign(new Error("NEXT_REDIRECT"), { digest: "NEXT_REDIRECT;replace;/login;303;" }),
    );
    await expect(HomeProfilesBoard({})).rejects.toThrow(/NEXT_REDIRECT/);
    expect(screen.queryByText("Home could not open just now.")).toBeNull();
  });

  it("shows a live profile and an unfinished draft with their own status", async () => {
    const draftId = "00000000-0000-0000-0000-000000000088";
    mocks.listOwnProfiles.mockResolvedValueOnce([
      {
        id: profileId,
        subject_full_name: "Live Member",
        status: "active",
        member_code: "SL010003",
        profile_type: "vara",
      },
      {
        id: draftId,
        subject_full_name: "New profile",
        status: "draft",
        member_code: "SL010099",
        profile_type: "vadhu",
      },
    ]);
    render(await HomeProfilesBoard({}));
    expect(screen.queryByText("Home could not open just now.")).toBeNull();
    expect(screen.getByText("Live Profile")).toBeTruthy();
    expect(screen.getByText("Draft")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Open Live profile" }).getAttribute("href")).toBe(`/app/profiles/${profileId}`);
    expect(screen.getByRole("link", { name: "Open New profile" }).getAttribute("href")).toBe(`/app/profiles/${draftId}`);
  });

  it("happy: photo, name, and profile ID open that card’s My Profile (multi-profile)", async () => {
    const secondId = "00000000-0000-0000-0000-000000000099";
    mocks.listOwnProfiles.mockResolvedValueOnce([
      {
        id: profileId,
        subject_full_name: "Jayesh Kumar",
        status: "active",
        member_code: "SL010003",
        profile_type: "vara",
      },
      {
        id: secondId,
        subject_full_name: "Anita Devi",
        status: "active",
        member_code: "SL010004",
        profile_type: "vadhu",
      },
    ]);
    render(await HomeProfilesBoard({}));
    const jayesh = screen.getByRole("link", { name: "Open Jayesh profile" });
    expect(jayesh.getAttribute("href")).toBe(`/app/profiles/${profileId}`);
    expect(screen.getByRole("link", { name: "Jayesh" }).getAttribute("href")).toBe(`/app/profiles/${profileId}`);
    expect(screen.getByRole("link", { name: "SL010003" }).getAttribute("href")).toBe(`/app/profiles/${profileId}`);
    expect(screen.getByRole("link", { name: "Open Anita profile" }).getAttribute("href")).toBe(
      `/app/profiles/${secondId}`,
    );
    expect(screen.getByRole("link", { name: "Anita" }).getAttribute("href")).toBe(`/app/profiles/${secondId}`);
    expect(screen.getByRole("link", { name: "SL010004" }).getAttribute("href")).toBe(`/app/profiles/${secondId}`);
  });
});
