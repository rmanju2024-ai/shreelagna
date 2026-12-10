import { describe, expect, it } from "vitest";
import { chatThreadLoadFate } from "./chat-thread-load";

describe("chatThreadLoadFate", () => {
  const ok = {
    thread: { id: "t1" },
    mineOk: true,
    canChat: true,
    otherOpen: true,
  };

  it("retries when a query failed after idle refresh", () => {
    expect(chatThreadLoadFate({ ...ok, threadError: { message: "JWT expired" }, thread: null })).toBe("retry");
    expect(chatThreadLoadFate({ ...ok, interestError: { message: "timeout" } })).toBe("retry");
    expect(chatThreadLoadFate({ ...ok, otherError: { message: "network" } })).toBe("retry");
  });

  it("sends known-missing threads back to the Inbox list instead of a soft 404", () => {
    expect(chatThreadLoadFate({ ...ok, thread: null })).toBe("gone");
    expect(chatThreadLoadFate({ ...ok, mineOk: false })).toBe("gone");
    expect(chatThreadLoadFate({ ...ok, canChat: false })).toBe("gone");
    expect(chatThreadLoadFate({ ...ok, otherOpen: false })).toBe("gone");
  });

  it("keeps a healthy thread open", () => {
    expect(chatThreadLoadFate(ok)).toBe("ok");
  });
});
