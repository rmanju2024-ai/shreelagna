import { describe, expect, it, vi } from "vitest";
import { sendPeekChat } from "@/app/app/match/actions";

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(),
  createServiceClient: vi.fn(),
  requireWorkingProfile: vi.fn(),
  loadMembership: vi.fn(),
  loadHouseReady: vi.fn(),
  loadBlockedProfileIds: vi.fn(),
  chatReceivedCopy: vi.fn(),
  previewText: vi.fn(),
  viewerEmailVerified: vi.fn(),
  displayFirstName: vi.fn(),
  revalidate: vi.fn(),
  after: vi.fn(),
  loadMemberGate: vi.fn(),
}));

vi.mock("@/lib/auth/member-gate", () => ({
  loadMemberGate: mocks.loadMemberGate,
  requireMemberGate: async () => {
    const gate = await mocks.loadMemberGate();
    if (!gate?.ok) throw new Error("/login?next=%2Fapp");
    return gate;
  },
}));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient, createServiceClient: mocks.createServiceClient }));
vi.mock("@/lib/profile/working-profile", () => ({ requireWorkingProfile: mocks.requireWorkingProfile }));
vi.mock("@/lib/membership/load", () => ({ loadMembership: mocks.loadMembership }));
vi.mock("@/lib/profile/house-ready", () => ({ loadHouseReady: mocks.loadHouseReady, viewerEmailVerified: mocks.viewerEmailVerified }));
vi.mock("@/lib/safety/blocked", () => ({ loadBlockedProfileIds: mocks.loadBlockedProfileIds }));
vi.mock("@/lib/match/alert-copy", () => ({
  // Only chat is relevant for these tests; the other exports are referenced by the module.
  chatReceivedCopy: mocks.chatReceivedCopy,
  interestAcceptedCopy: vi.fn(),
  interestAcceptedOwnCopy: vi.fn(),
  interestDeclinedCopy: vi.fn(),
}));
vi.mock("@/lib/match/chat-ui", () => ({ previewText: mocks.previewText }));
vi.mock("@/lib/profile/options", () => ({ displayFirstName: mocks.displayFirstName }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidate }));
vi.mock("next/server", () => ({ after: mocks.after }));

function buildSupabaseStub(args: {
  threadId: string;
  mineId: string;
  otherId: string;
  frozen?: boolean;
}) {
  const { threadId, mineId, otherId, frozen = false } = args;
  return {
    from(table: string) {
      if (table === "threads") {
        return {
          select() {
            return this;
          },
          eq(_col: string, _val: string) {
            return this;
          },
          maybeSingle: async () => ({
            data: { id: threadId, profile_a: mineId, profile_b: otherId, frozen },
            error: null,
          }),
        };
      }
      if (table === "profiles") {
        return {
          select() {
            return this;
          },
          in: async () => ({
            data: [
              { id: mineId, status: "active", created_by: "owner", subject_full_name: "Mine" },
              { id: otherId, status: "active", created_by: "other-owner", subject_full_name: "Other" },
            ],
          }),
        };
      }
      if (table === "interests") {
        return {
          select() {
            return this;
          },
          or() {
            return this;
          },
          limit: async () => ({
            data: [
              {
                from_profile_id: mineId,
                to_profile_id: otherId,
                status: "accepted",
                created_at: new Date().toISOString(),
              },
            ],
          }),
        };
      }
      if (table === "messages") {
        return {
          insert() {
            return {
              select() {
                return this;
              },
              single: async () => ({
                data: { id: "msg-1", created_at: new Date().toISOString() },
                error: null,
              }),
            };
          },
          update() {
            return {
              eq() {
                return this;
              },
              neq() {
                return this;
              },
              is: async () => ({}),
            };
          },
        };
      }
      if (table === "notices") {
        return {
          insert: async () => ({}),
        };
      }
      throw new Error(`Unexpected table: ${table}`);
    },
  };
}

function formData(overrides: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(overrides)) fd.set(k, v);
  return fd;
}

describe("Chat corner cache refresh (revalidatePath on happy/unhappy)", () => {
  it("happy: sending a valid message revalidates /app/chat and /app/alerts", async () => {
    const threadId = "thread-1";
    const mineId = "mine-profile";
    const otherId = "other-profile";

    mocks.createServiceClient.mockReturnValue(null);
    mocks.requireWorkingProfile.mockResolvedValue({ id: mineId });
    mocks.loadMembership.mockResolvedValue({ live: true });
    mocks.viewerEmailVerified.mockResolvedValue(true);
    mocks.loadHouseReady.mockResolvedValue({ ready: true, phoneVerified: true });
    mocks.loadBlockedProfileIds.mockResolvedValue(new Set());
    mocks.chatReceivedCopy.mockReturnValue({ kind: "chat", title: "Chat", body: "Body" });
    mocks.previewText.mockReturnValue("Preview");
    mocks.displayFirstName.mockImplementation((s: string) => s);
    mocks.after.mockImplementation((fn: () => Promise<void>) => void fn());
    const supabase = buildSupabaseStub({ threadId, mineId, otherId });
    mocks.createClient.mockResolvedValue(supabase);
    mocks.loadMemberGate.mockResolvedValue({
      ok: true,
      supabase,
      me: { id: "owner", role: "member", active_profile_id: mineId },
    });

    mocks.revalidate.mockClear();
    const res = await sendPeekChat(
      formData({
        thread_id: threadId,
        to_profile_id: otherId,
        body: "Hello",
        next: "/app/chat",
      }),
    );

    expect(res.ok).toBe(true);
    expect(mocks.revalidate).toHaveBeenCalledWith(`/app/chat/${threadId}`);
    expect(mocks.revalidate).toHaveBeenCalledWith("/app/chat");
    expect(mocks.revalidate).toHaveBeenCalledWith("/app/alerts");
  });

  it("unhappy: empty message does not revalidate corner badge sources", async () => {
    mocks.createServiceClient.mockReturnValue(null);
    mocks.requireWorkingProfile.mockResolvedValue({ id: "mine-profile" });
    mocks.loadMembership.mockResolvedValue({ live: true });
    mocks.viewerEmailVerified.mockResolvedValue(true);
    mocks.loadHouseReady.mockResolvedValue({ ready: true, phoneVerified: true });
    mocks.loadBlockedProfileIds.mockResolvedValue(new Set());
    mocks.chatReceivedCopy.mockReturnValue({ kind: "chat", title: "Chat", body: "Body" });
    mocks.previewText.mockReturnValue("Preview");
    mocks.displayFirstName.mockImplementation((s: string) => s);
    mocks.after.mockImplementation((fn: () => Promise<void>) => void fn());

    const supabase = buildSupabaseStub({ threadId: "t1", mineId: "m1", otherId: "o1" });
    mocks.createClient.mockResolvedValue(supabase);
    mocks.loadMemberGate.mockResolvedValue({
      ok: true,
      supabase,
      me: { id: "owner", role: "member", active_profile_id: "m1" },
    });

    mocks.revalidate.mockClear();
    const res = await sendPeekChat(
      formData({
        thread_id: "t1",
        to_profile_id: "o1",
        body: "",
        next: "/app/chat",
      }),
    );

    expect(res.ok).toBe(false);
    expect(mocks.revalidate).not.toHaveBeenCalled();
  });

  it("unhappy: frozen thread does not revalidate corner badge sources", async () => {
    mocks.createServiceClient.mockReturnValue(null);
    mocks.requireWorkingProfile.mockResolvedValue({ id: "mine-profile" });
    mocks.loadMembership.mockResolvedValue({ live: true });
    mocks.viewerEmailVerified.mockResolvedValue(true);
    mocks.loadHouseReady.mockResolvedValue({ ready: true, phoneVerified: true });
    mocks.loadBlockedProfileIds.mockResolvedValue(new Set());
    mocks.chatReceivedCopy.mockReturnValue({ kind: "chat", title: "Chat", body: "Body" });
    mocks.previewText.mockReturnValue("Preview");
    mocks.displayFirstName.mockImplementation((s: string) => s);
    mocks.after.mockImplementation((fn: () => Promise<void>) => void fn());

    const supabase = buildSupabaseStub({
      threadId: "t-frozen",
      mineId: "m-frozen",
      otherId: "o-frozen",
      frozen: true,
    });
    mocks.createClient.mockResolvedValue(supabase);
    mocks.loadMemberGate.mockResolvedValue({
      ok: true,
      supabase,
      me: { id: "owner", role: "member", active_profile_id: "m-frozen" },
    });

    mocks.revalidate.mockClear();
    const res = await sendPeekChat(
      formData({
        thread_id: "t-frozen",
        to_profile_id: "o-frozen",
        body: "Hello",
        next: "/app/chat",
      }),
    );

    expect(res.ok).toBe(false);
    expect(mocks.revalidate).not.toHaveBeenCalled();
  });
});

