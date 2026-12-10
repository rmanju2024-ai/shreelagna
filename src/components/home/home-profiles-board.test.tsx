// @vitest-environment jsdom

import { createClient } from "@supabase/supabase-js";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HomeProfilesBoard } from "./home-profiles-board";

const mocks = vi.hoisted(() => ({ getAuth: vi.fn(), ensureAppUser: vi.fn(), listOwnProfiles: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ getAuth: mocks.getAuth, ensureAppUser: mocks.ensureAppUser }));
vi.mock("@/lib/profile/own-profile", () => ({ listOwnProfiles: mocks.listOwnProfiles }));
vi.mock("@/lib/supabase/server", () => ({ createServiceClient: () => null }));
vi.mock("@/app/app/profiles/actions", () => ({ setActiveProfile: vi.fn() }));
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
    const renewal = new FormData(notices.getByRole("button", { name: "Dismiss renewal reminder" }).closest("form")!);
    const expert = new FormData(notices.getByRole("button", { name: "Dismiss expert note" }).closest("form")!);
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
    expect(notices.getByText("Marriage fixed")).toBeTruthy();
    expect(notices.getByText(/Matching tools stay closed/i)).toBeTruthy();
    expect(notices.getByRole("link", { name: "Open profile" }).getAttribute("href")).toBe(`/app/profiles/${profileId}`);
    expect(notices.queryByRole("link", { name: "Finish now" })).toBeNull();
  });

  it("shows a Closed home notice when staff closed the working profile", async () => {
    mocks.listOwnProfiles.mockResolvedValueOnce([
      { id: profileId, subject_full_name: "Test Member", status: "banned", member_code: "TM1" },
    ]);
    render(await HomeProfilesBoard({}));
    const notices = within(screen.getByRole("region", { name: "Important notice" }));
    expect(notices.getByText("Closed")).toBeTruthy();
    expect(notices.getByText(/closed by the house/i)).toBeTruthy();
    expect(notices.getByRole("link", { name: "Help & support" }).getAttribute("href")).toBe("/about?tab=help");
    expect(notices.queryByRole("link", { name: "Finish now" })).toBeNull();
  });
});
