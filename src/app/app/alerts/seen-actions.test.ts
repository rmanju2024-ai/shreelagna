import { beforeEach, describe, expect, it, vi } from "vitest";
import { acknowledgeAlerts } from "./seen-actions";

const mocks = vi.hoisted(() => ({
  getAuth: vi.fn(),
  ensureAppUser: vi.fn(),
  refresh: vi.fn(),
  revalidateInboxBadges: vi.fn(),
  from: vi.fn(),
  update: vi.fn(),
  eq: vi.fn(),
  neq: vi.fn(),
  is: vi.fn(),
  or: vi.fn(),
  after: vi.fn(),
  syncViews: vi.fn(),
  listOwnProfiles: vi.fn(),
}));
vi.mock("@/lib/auth/session", () => ({ getAuth: mocks.getAuth, ensureAppUser: mocks.ensureAppUser }));
vi.mock("next/cache", () => ({ refresh: mocks.refresh }));
vi.mock("next/server", () => ({ after: mocks.after }));
vi.mock("@/lib/notices/revalidate-inbox-badges", () => ({ revalidateInboxBadges: mocks.revalidateInboxBadges }));
vi.mock("@/lib/supabase/server", () => ({ createServiceClient: () => null }));
vi.mock("@/lib/profile/own-profile", () => ({ listOwnProfiles: mocks.listOwnProfiles }));
vi.mock("@/lib/notify/house-notice", () => ({ syncProfileViewNotices: mocks.syncViews }));

const memberId = "00000000-0000-0000-0000-000000000001";
const profileId = "00000000-0000-0000-0000-000000000002";
const row = { id: "00000000-0000-0000-0000-000000000003", createdAt: "2026-12-05T05:10:32.123456+00:00" };
const input = { profileId, firstView: false, rows: [row] };
const db = { from: mocks.from };

beforeEach(() => {
  vi.resetAllMocks();
  mocks.getAuth.mockResolvedValue({ supabase: db, user: { id: memberId } });
  mocks.ensureAppUser.mockResolvedValue({ id: memberId, role: "member" });
  mocks.from.mockReturnValue(mocks);
  mocks.update.mockReturnValue(mocks);
  mocks.eq.mockReturnValue(mocks);
  mocks.neq.mockReturnValue(mocks);
  mocks.is.mockReturnValue(mocks);
  mocks.or.mockResolvedValue({ error: null });
  mocks.listOwnProfiles.mockResolvedValue([{ id: profileId }]);
  mocks.syncViews.mockResolvedValue(false);
});

describe("acknowledge Alerts", () => {
  it("only updates this member's still-unread non-chat notice versions and refreshes the badge", async () => {
    expect(await acknowledgeAlerts(input)).toBe(true);
    expect(mocks.from).toHaveBeenCalledExactlyOnceWith("notices");
    expect(mocks.update).toHaveBeenCalledExactlyOnceWith({ read_at: expect.any(String) });
    expect(mocks.eq).toHaveBeenCalledWith("user_id", memberId);
    expect(mocks.eq).toHaveBeenCalledWith("for_profile_id", profileId);
    expect(mocks.neq).toHaveBeenCalledExactlyOnceWith("kind", "chat");
    expect(mocks.is).toHaveBeenCalledExactlyOnceWith("read_at", null);
    expect(mocks.or).toHaveBeenCalledExactlyOnceWith(`and(id.eq.${row.id},created_at.eq.${row.createdAt})`);
    expect(mocks.revalidateInboxBadges).toHaveBeenCalledTimes(1);
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
  });

  it("does not mutate for a signed-out request or malformed snapshot", async () => {
    mocks.getAuth.mockResolvedValueOnce({ supabase: null, user: null });
    expect(await acknowledgeAlerts(input)).toBe(false);
    expect(await acknowledgeAlerts({ ...input, rows: [{ ...row, createdAt: `${row.createdAt}),id.neq.none` }] })).toBe(false);
    expect(mocks.getAuth).toHaveBeenCalledTimes(1);
    expect(mocks.from).not.toHaveBeenCalled();
    expect(mocks.refresh).not.toHaveBeenCalled();
  });

  it("updates the badge after a partially successful batch and reports the failure", async () => {
    mocks.or.mockResolvedValueOnce({ error: null }).mockResolvedValueOnce({ error: "temporary" });
    const rows = Array.from({ length: 41 }, (_, i) => ({ ...row, id: `00000000-0000-0000-0000-${String(i).padStart(12, "0")}` }));
    expect(await acknowledgeAlerts({ ...input, rows })).toBe(false);
    expect(mocks.or).toHaveBeenCalledTimes(2);
    expect(mocks.revalidateInboxBadges).toHaveBeenCalledTimes(1);
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
  });

  it("refreshes for newly backfilled views even if the initial feed was empty", async () => {
    mocks.syncViews.mockResolvedValueOnce(true);
    expect(await acknowledgeAlerts({ profileId, firstView: true, rows: [] })).toBe(true);
    expect(mocks.syncViews).toHaveBeenCalledExactlyOnceWith(db, memberId, profileId);
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.revalidateInboxBadges).toHaveBeenCalledTimes(1);
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
  });
});
