import { describe, expect, it } from "vitest";
import { ownerChatSendLock } from "./chat-send-lock";

describe("ownerChatSendLock", () => {
  it("keeps staff review lock short", () => {
    const lock = ownerChatSendLock("pending_review");
    expect(lock?.kind).toBe("review");
    expect(lock).toEqual({
      kind: "review",
      title: "Under review",
      body: "Sending opens when live.",
    });
  });

  it("locks hold the same way", () => {
    expect(ownerChatSendLock("on_hold")).toEqual({
      kind: "hold",
      title: "On hold",
      body: "Sending opens after review.",
    });
  });

  it("leaves live profiles unlocked", () => {
    expect(ownerChatSendLock("active")).toBeNull();
    expect(ownerChatSendLock(null)).toBeNull();
  });
});
