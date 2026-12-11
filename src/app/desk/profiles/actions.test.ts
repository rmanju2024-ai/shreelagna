import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireDesk: vi.fn(),
  writeAudit: vi.fn(),
  refreshDesk: vi.fn(),
  recordStaffReviewNotice: vi.fn(),
  rpc: vi.fn(),
  from: vi.fn(),
  select: vi.fn(),
  eq: vi.fn(),
  maybeSingle: vi.fn(),
  update: vi.fn(),
  updateEq: vi.fn(),
}));

vi.mock("@/lib/desk/access", () => ({ requireDesk: mocks.requireDesk }));
vi.mock("@/lib/desk/audit", () => ({ writeAudit: mocks.writeAudit }));
vi.mock("@/lib/desk/refresh", () => ({ refreshDesk: mocks.refreshDesk }));
vi.mock("@/lib/notify/house-notice", () => ({ recordStaffReviewNotice: mocks.recordStaffReviewNotice }));
vi.mock("@/lib/supabase/server", () => ({
  createServiceClient: () => ({ from: mocks.from, rpc: mocks.rpc }),
}));

import { setProfileStatus } from "./actions";

const version = "2026-04-01T10:00:00.000Z";
const profile = {
  id: "profile-1",
  created_by: "member-1",
  subject_full_name: "Test Member",
  member_code: "MC-1",
  current_city: "Bengaluru",
  current_state: "Karnataka",
  trust_review_note: "",
  updated_at: version,
  assigned_to: "staff-1",
  status: "pending_review",
};

function form(status: string, extra: Record<string, string> = {}) {
  const data = new FormData();
  data.set("id", "profile-1");
  data.set("status", status);
  data.set("version", version);
  for (const [key, value] of Object.entries(extra)) data.set(key, value);
  return data;
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.requireDesk.mockResolvedValue({
    allowed: true,
    admin: false,
    me: { id: "staff-1", role: "service" },
    supabase: { from: mocks.from, rpc: mocks.rpc },
  });
  mocks.from.mockReturnValue({ select: mocks.select, update: mocks.update });
  mocks.select.mockReturnValue({ eq: mocks.eq });
  mocks.eq.mockReturnValue({ maybeSingle: mocks.maybeSingle });
  mocks.maybeSingle.mockResolvedValue({ data: profile, error: null });
  mocks.rpc.mockResolvedValue({ data: true, error: null });
  mocks.update.mockReturnValue({ eq: mocks.updateEq });
  mocks.updateEq.mockResolvedValue({ error: null });
  mocks.writeAudit.mockResolvedValue(undefined);
  mocks.recordStaffReviewNotice.mockResolvedValue(undefined);
});

describe("setProfileStatus", () => {
  it("happy: saves a live release and audits the status change", async () => {
    expect(await setProfileStatus(null, form("active"))).toBe("Profile decision saved.");
    expect(mocks.rpc).toHaveBeenCalledWith("save_desk_profile_status", {
      p_profile_id: "profile-1",
      p_version: version,
      p_status: "active",
      p_note: null,
    });
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.writeAudit).toHaveBeenCalled();
    expect(mocks.refreshDesk).toHaveBeenCalled();
  });

  it("happy: marriage fixed stamps desk marriage columns", async () => {
    expect(await setProfileStatus(null, form("married", { review_comment: "Found through house" }))).toBe(
      "Profile decision saved.",
    );
    expect(mocks.update).toHaveBeenCalledWith(
      expect.objectContaining({
        marriage_source: "desk",
        marriage_note: "Found through house",
      }),
    );
    expect(mocks.writeAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "profile.status",
        metadata: expect.objectContaining({ marriageSource: "desk" }),
      }),
    );
  });

  it("unhappy: marriage column failure still reports the incomplete save", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.updateEq.mockResolvedValueOnce({ error: { message: "column missing" } });
    expect(await setProfileStatus(null, form("married"))).toBe(
      "Marriage fixed was saved, but marriage details could not be recorded. Try again.",
    );
    expect(mocks.writeAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        metadata: expect.objectContaining({ denied: true, reason: "marriage_columns" }),
      }),
    );
    expect(mocks.writeAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "profile.status",
        metadata: expect.objectContaining({ marriageColumnsFailed: true }),
      }),
    );
    expect(mocks.refreshDesk).toHaveBeenCalled();
    spy.mockRestore();
  });

  it("unhappy: unassigned work is denied before the RPC", async () => {
    mocks.maybeSingle.mockResolvedValueOnce({
      data: { ...profile, assigned_to: null },
      error: null,
    });
    expect(await setProfileStatus(null, form("active"))).toMatch(/Take this profile/i);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("unhappy: stale version is denied before the RPC", async () => {
    mocks.maybeSingle.mockResolvedValueOnce({
      data: { ...profile, updated_at: "older" },
      error: null,
    });
    expect(await setProfileStatus(null, form("active"))).toMatch(/Refresh the queue/i);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});
