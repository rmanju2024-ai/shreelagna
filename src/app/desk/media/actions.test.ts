import { beforeEach, describe, expect, it, vi } from "vitest";
import { reviewMediaItem } from "./actions";

const mocks = vi.hoisted(() => ({
  requireDesk: vi.fn(),
  rpc: vi.fn(),
  single: vi.fn(),
  record: vi.fn(),
  audit: vi.fn(),
  refresh: vi.fn(),
}));
vi.mock("@/lib/desk/access", () => ({ requireDesk: mocks.requireDesk }));
vi.mock("@/lib/desk/audit", () => ({ writeAudit: mocks.audit }));
vi.mock("@/lib/notify/house-notice", () => ({ recordCollapsibleNotice: mocks.record }));
vi.mock("@/lib/desk/refresh", () => ({ refreshDesk: mocks.refresh }));
vi.mock("@/lib/supabase/server", () => ({ createServiceClient: () => null }));

const id = "00000000-0000-0000-0000-000000000001";
const db = { rpc: mocks.rpc };
const applied = {
  outcome: "applied", profile_id: "profile", owner_id: "owner", media_kind: "photo", profile_held: true,
};

function form(decision: string, reason = "blur") {
  const data = new FormData();
  data.set("id", id);
  data.set("decision", decision);
  data.set("reason", reason);
  return data;
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.requireDesk.mockResolvedValue({ allowed: true, supabase: db, me: { id: "actor", role: "service" } });
  mocks.rpc.mockReturnValue({ single: mocks.single });
});

describe("Desk Media action", () => {
  it("only calls the staff RPC for a permitted review with a valid reason", async () => {
    expect(await reviewMediaItem(null, form("rejected", "unknown"))).toEqual({ message: "Choose a rejection reason." });
    mocks.requireDesk.mockResolvedValue({ allowed: false });
    expect(await reviewMediaItem(null, form("approved"))).toEqual({ message: "Only desk staff can review media." });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("notifies and audits only the confirmed decision and hold", async () => {
    mocks.single.mockResolvedValue({ data: applied });
    expect(await reviewMediaItem(null, form("rejected"))).toEqual({ message: "Photo rejected and profile placed on hold." });
    expect(mocks.rpc).toHaveBeenCalledWith("review_desk_media", {
      p_media_id: id, p_decision: "rejected", p_reason: "blur",
    });
    expect(mocks.record).toHaveBeenCalledWith(db, {
      userId: "owner", kind: "media_hold", title: "Your profile is on hold",
      body: "Your profile is on hold. Please add a clearer photograph.",
      href: "/app/profiles/profile?edit=1&section=album", forProfileId: "profile", matchProfileId: "profile",
    });
    expect(mocks.audit).toHaveBeenCalledWith({
      actorUserId: "actor", actorRole: "service", action: "media.review", entityType: "media", entityId: id,
      metadata: { decision: "rejected", reason: "blur", kind: "photo", profile: "profile" },
    });
    expect(mocks.refresh).toHaveBeenCalledWith(["/desk/profiles", "/app/profiles/profile", "/browse"]);
  });

  it("does not claim a hold or send a notice for an unapplied review", async () => {
    mocks.single.mockResolvedValueOnce({ data: { outcome: "not_pending" } })
      .mockResolvedValueOnce({ data: null, error: { message: "lookup failed" } });
    expect((await reviewMediaItem(null, form("rejected"))).message).toContain("no longer pending");
    expect((await reviewMediaItem(null, form("rejected"))).message).toContain("Could not confirm");
    expect(mocks.record).not.toHaveBeenCalled();
    expect(mocks.audit).not.toHaveBeenCalled();
    expect(mocks.refresh).toHaveBeenCalledExactlyOnceWith(["/desk/profiles"]);
  });

  it("keeps the existing rejection notice when the profile stays active", async () => {
    mocks.single.mockResolvedValue({ data: { ...applied, profile_held: false } });
    expect(await reviewMediaItem(null, form("rejected"))).toEqual({ message: "Media rejected." });
    expect(mocks.record).toHaveBeenCalledWith(db, expect.objectContaining({
      title: "Photograph not accepted", body: "Please add a clearer photograph.",
    }));
  });

  it("happy: approves a pending photograph without a member notice", async () => {
    mocks.single.mockResolvedValue({ data: { ...applied, profile_held: false } });
    expect(await reviewMediaItem(null, form("approved"))).toEqual({ message: "Media approved." });
    expect(mocks.rpc).toHaveBeenCalledWith("review_desk_media", {
      p_media_id: id, p_decision: "approved", p_reason: null,
    });
    expect(mocks.record).not.toHaveBeenCalled();
    expect(mocks.audit).toHaveBeenCalledWith(expect.objectContaining({
      metadata: expect.objectContaining({ decision: "approved", reason: null, kind: "photo" }),
    }));
  });

  it("happy: keeps intro media on hold without rejecting", async () => {
    mocks.single.mockResolvedValue({ data: { ...applied, media_kind: "video", profile_held: false } });
    expect(await reviewMediaItem(null, form("pending"))).toEqual({ message: "Media kept on hold." });
    expect(mocks.record).not.toHaveBeenCalled();
    expect(mocks.audit).toHaveBeenCalledWith(expect.objectContaining({
      metadata: expect.objectContaining({ decision: "pending", kind: "video" }),
    }));
  });

  it("unhappy: rejects malformed media ids before the RPC", async () => {
    const data = new FormData();
    data.set("id", "not-a-uuid");
    data.set("decision", "approved");
    expect(await reviewMediaItem(null, data)).toEqual({ message: "Choose a valid media review action." });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("edge: still audits when the member notice cannot be confirmed", async () => {
    mocks.single.mockResolvedValue({ data: applied });
    mocks.record.mockRejectedValueOnce(new Error("notice down"));
    expect(await reviewMediaItem(null, form("rejected"))).toEqual({
      message: "Photo rejected and profile placed on hold. The member notice could not be confirmed.",
    });
    expect(mocks.audit).toHaveBeenCalled();
    expect(mocks.refresh).toHaveBeenCalled();
  });
});
