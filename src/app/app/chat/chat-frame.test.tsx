// @vitest-environment jsdom

import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ChatFrame } from "./chat-thread-list";

const navigation = vi.hoisted(() => ({ path: "/app/chat" }));
vi.mock("next/navigation", () => ({ usePathname: () => navigation.path }));

afterEach(() => {
  navigation.path = "/app/chat";
  cleanup();
});

describe("ChatFrame", () => {
  it("marks the mobile thread layout only when a conversation is open", () => {
    const { container, rerender } = render(
      <ChatFrame>
        <span>pane</span>
      </ChatFrame>,
    );
    expect(container.firstElementChild?.className).toBe("wc-shell");

    navigation.path = "/app/chat/thread-1";
    rerender(
      <ChatFrame>
        <span>pane</span>
      </ChatFrame>,
    );
    expect(container.firstElementChild?.className).toBe("wc-shell has-thread");
  });
});
