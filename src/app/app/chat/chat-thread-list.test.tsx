// @vitest-environment jsdom

import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ChatThreadList, type ChatThreadRow } from "./chat-thread-list";

const navigation = vi.hoisted(() => ({ path: "/app/chat" }));
vi.mock("next/navigation", () => ({ usePathname: () => navigation.path }));

afterEach(() => {
  navigation.path = "/app/chat";
  cleanup();
});

const threads: ChatThreadRow[] = [
  { id: "p", name: "Priya", photo: null, stamp: "10:00 am", preview: "Hello", unread: "2" },
  { id: "a", name: "Anu", photo: null, stamp: "9:00 am", preview: "Namaskara", unread: "1" },
  { id: "m", name: "Mira", photo: null, stamp: "Yesterday", preview: "Old message", unread: "3", readOnly: true },
];

describe("ChatThreadList", () => {
  it("only clears the open member conversation's unread pill", () => {
    const { rerender } = render(<ChatThreadList threads={threads} />);
    expect(screen.getByLabelText("2 unread messages")).toBeTruthy();
    expect(screen.getByLabelText("1 unread message")).toBeTruthy();
    expect(screen.queryByLabelText("3 unread messages")).toBeNull();
    expect(screen.getByText("Read only")).toBeTruthy();

    navigation.path = "/app/chat/p";
    rerender(<ChatThreadList threads={threads} />);
    const active = screen.getByRole("link", { name: /Priya/ });
    expect(active.getAttribute("aria-current")).toBe("page");
    expect(within(active).queryByLabelText("2 unread messages")).toBeNull();
    expect(screen.getByLabelText("1 unread message")).toBeTruthy();
  });

  it("retains explicit selection and existing query parameters in the staff preview", () => {
    navigation.path = "/desk/people";
    render(<ChatThreadList threads={threads} hrefBase="/desk/people?id=123&section=profile" activeId="p" />);
    const active = screen.getByRole("link", { name: /Priya/ });
    expect(active.getAttribute("aria-current")).toBe("page");
    expect(active.getAttribute("href")).toBe("/desk/people?id=123&peek=inbox&tab=chats&thread=p");
    expect(within(active).getByLabelText("2 unread messages")).toBeTruthy();
  });
});
