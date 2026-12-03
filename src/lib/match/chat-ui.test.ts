import { describe, expect, it } from "vitest";
import {
  chatBodyLine,
  countByKey,
  DELETED_CHAT_LINE,
  inboxBadgeCount,
  incomingUnread,
  latestByThread,
  pickFirstChat,
  previewText,
  unreadLabel,
  waitingInterestCount,
} from "./chat-ui";

describe("chat list helpers", () => {
  it("keeps the newest message per thread", () => {
    const map = latestByThread([
      { thread_id: "a", created_at: "2026-01-01T10:00:00Z", body: "old" },
      { thread_id: "a", created_at: "2026-01-02T10:00:00Z", body: "new" },
      { thread_id: "b", created_at: "2026-01-01T09:00:00Z", body: "other" },
    ]);
    expect(map.get("a")?.body).toBe("new");
    expect(map.size).toBe(2);
  });

  it("builds a short preview", () => {
    expect(previewText("")).toBe("Open this conversation");
    expect(previewText("  hello   world ")).toBe("hello world");
    expect(previewText("x".repeat(60)).endsWith("…")).toBe(true);
    expect(previewText("x".repeat(60)).length).toBe(42);
  });

  it("counts unread per chat link and caps the label", () => {
    const counts = countByKey(["/app/chat/1", "/app/chat/1", null, "/app/chat/2"]);
    expect(counts.get("/app/chat/1")).toBe(2);
    expect(counts.get("/app/chat/2")).toBe(1);
    expect(unreadLabel(0)).toBe("");
    expect(unreadLabel(7)).toBe("7");
    expect(unreadLabel(100)).toBe("100");
    expect(unreadLabel(150)).toBe("150");
    expect(unreadLabel(1000)).toBe("999+");
  });

  it("counts one unread chat once, even when several lines are waiting", () => {
    const lines = [
      { thread_id: "a", sender_profile_id: "them" },
      { thread_id: "a", sender_profile_id: "them" },
      { thread_id: "a", sender_profile_id: "me" },
      { thread_id: "b", sender_profile_id: "them" },
      { thread_id: "hidden", sender_profile_id: "them" },
    ];
    const visible = new Set(["a", "b"]);
    const perChat = incomingUnread(lines, ["me"], visible);
    expect(perChat.get("a")).toBe(2);
    expect(perChat.get("b")).toBe(1);
    expect(perChat.has("hidden")).toBe(false);
    expect(perChat.size).toBe(2);
    expect(inboxBadgeCount(perChat.size, 1)).toBe(3);
    expect(inboxBadgeCount(0, 0)).toBe(0);
  });

  it("keeps a received interest until it is accepted or declined", () => {
    const rows = [
      { from_profile_id: "them", to_profile_id: "me", status: "pending" },
      { from_profile_id: "other", to_profile_id: "me", status: "accepted" },
      { from_profile_id: "no", to_profile_id: "me", status: "declined" },
      { from_profile_id: "me", to_profile_id: "them", status: "pending" },
      { from_profile_id: "blocked", to_profile_id: "me", status: "pending" },
    ];
    expect(waitingInterestCount(rows, ["me"], new Set(["blocked"]))).toBe(1);
  });

  it("opens the top active conversation", () => {
    const threads = [
      { id: "t1", profile_a: "me", profile_b: "gone" },
      { id: "t2", profile_a: "pal", profile_b: "me" },
      { id: "t3", profile_a: "me", profile_b: "other" },
    ];
    const others = new Map([
      ["gone", { status: "deleted" }],
      ["pal", { status: "active" }],
      ["other", { status: "active" }],
    ]);
    expect(pickFirstChat(threads, ["me"], others)?.id).toBe("t2");
    expect(pickFirstChat(threads, ["me"], new Map())).toBeNull();
    expect(pickFirstChat([], ["me"], others)).toBeNull();
  });

  it("shows a deleted line without exposing the old text", () => {
    expect(chatBodyLine("secret", true)).toBe(DELETED_CHAT_LINE);
    expect(chatBodyLine("hello", null)).toBe("hello");
  });
});
