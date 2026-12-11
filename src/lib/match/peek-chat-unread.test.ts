import { describe, expect, it } from "vitest";
import { peekChatUnreadCount } from "./peek-chat-unread";

describe("peekChatUnreadCount", () => {
  it("counts only unread peer messages", () => {
    expect(
      peekChatUnreadCount(
        [
          { sender_profile_id: "them", read_at: null },
          { sender_profile_id: "them", read_at: "2026-12-11T10:00:00Z" },
          { sender_profile_id: "me", read_at: null },
          { sender_profile_id: "them" },
        ],
        "me",
      ),
    ).toBe(2);
  });

  it("is zero when there is no working profile", () => {
    expect(peekChatUnreadCount([{ sender_profile_id: "them" }], null)).toBe(0);
  });
});
