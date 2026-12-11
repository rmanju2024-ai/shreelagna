import { beforeEach, describe, expect, it, vi } from "vitest";
import { markOpenChatSeen, unreadNoticeBadge } from "./unread-badge";

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  rpc: vi.fn(),
  getAuth: vi.fn(),
  headers: vi.fn(),
  after: vi.fn((fn: () => void) => fn()),
  revalidateInboxBadges: vi.fn(),
}));
vi.mock("@/lib/auth/session", () => ({ getAuth: mocks.getAuth }));
vi.mock("next/headers", () => ({ headers: mocks.headers }));
vi.mock("next/server", () => ({ after: mocks.after }));
vi.mock("@/lib/notices/revalidate-inbox-badges", () => ({ revalidateInboxBadges: mocks.revalidateInboxBadges }));
vi.mock("@/lib/supabase/server", () => ({ createServiceClient: () => ({ from: mocks.from }) }));

function updateChain(count: number, error: unknown = null) {
  const query = {
    update: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    neq: vi.fn().mockReturnThis(),
    is: vi.fn().mockReturnThis(),
    lte: vi.fn().mockResolvedValue({ count, error }),
  };
  return query;
}

describe("Inbox activity", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.getAuth.mockResolvedValue({ user: { id: "member" }, supabase: { rpc: mocks.rpc } });
    mocks.headers.mockResolvedValue(new Headers());
  });

  it("uses the member session for one aggregate, without legacy queries or writes", async () => {
    mocks.rpc.mockResolvedValue({ data: { chatUnread: 1, likesPending: 2, alertUnread: 130 }, error: null });
    expect(await unreadNoticeBadge("member")).toEqual({ chatUnread: 1, likesPending: 2, alertUnread: 130 });
    expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith("inbox_activity_counts");
    expect(mocks.from).not.toHaveBeenCalled();
  });

  it("does not load activity for an account other than the session account", async () => {
    expect(await unreadNoticeBadge("another")).toEqual({ chatUnread: 0, likesPending: 0, alertUnread: 0 });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it.each([
    ["next-router-prefetch", "1"],
    ["next-router-segment-prefetch", "/_tree"],
    ["sec-purpose", "prefetch;prerender"],
  ])("does not mark a conversation read for %s", async (header, value) => {
    mocks.headers.mockResolvedValue(new Headers({ [header]: value }));
    expect(await markOpenChatSeen("working", "member", "chat-1")).toBe(false);
    expect(mocks.from).not.toHaveBeenCalled();
  });

  it("acknowledges only incoming items up to the open snapshot, and reports a saved read", async () => {
    const messages = updateChain(1);
    const notices = updateChain(1);
    mocks.from.mockImplementation((table: string) => table === "messages" ? messages : notices);
    const through = "2026-12-05T11:00:00.000Z";
    expect(await markOpenChatSeen("working", "member", "chat-1", through)).toBe(true);
    expect(messages.neq).toHaveBeenCalledWith("sender_profile_id", "working");
    expect(messages.lte).toHaveBeenCalledWith("created_at", through);
    expect(notices.eq).toHaveBeenCalledWith("user_id", "member");
    expect(notices.eq).toHaveBeenCalledWith("href", "/app/chat/chat-1");
    expect(notices.lte).toHaveBeenCalledWith("created_at", through);
    expect(mocks.revalidateInboxBadges).toHaveBeenCalledTimes(1);
  });

  it("keeps notices unread if the message read receipt fails", async () => {
    mocks.from.mockReturnValue(updateChain(0, { code: "error" }));
    expect(await markOpenChatSeen("working", "member", "chat-1")).toBe(false);
    expect(mocks.from).toHaveBeenCalledExactlyOnceWith("messages");
    expect(mocks.revalidateInboxBadges).not.toHaveBeenCalled();
  });
});
