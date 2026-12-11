import { describe, expect, it } from "vitest";
import { ownerChatSendLock } from "./chat-send-lock";

describe("ownerChatSendLock", () => {
  it("highlights staff review clearly for chat", () => {
    const lock = ownerChatSendLock("pending_review");
    expect(lock?.kind).toBe("review");
    expect(lock?.title).toMatch(/staff review/i);
    expect(lock?.body).toMatch(/read earlier chats/i);
    expect(lock?.body).toMatch(/live/i);
  });

  it("locks hold the same way", () => {
    expect(ownerChatSendLock("on_hold")?.kind).toBe("hold");
  });

  it("leaves live profiles unlocked", () => {
    expect(ownerChatSendLock("active")).toBeNull();
    expect(ownerChatSendLock(null)).toBeNull();
  });
});
