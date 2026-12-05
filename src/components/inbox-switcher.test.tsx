// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { InboxSwitcherNav } from "./inbox-switcher";

const navigation = vi.hoisted(() => ({ pathname: "/app/chat" }));
vi.mock("next/navigation", () => ({
  usePathname: () => navigation.pathname,
}));

afterEach(() => {
  navigation.pathname = "/app/chat";
  cleanup();
});

describe("InboxSwitcher", () => {
  it("opens Chat, Interests and Alerts without a Back to Account link", () => {
    render(<InboxSwitcherNav active="chats" />);
    expect(screen.queryByRole("link", { name: /back to account/i })).toBeNull();
    expect(screen.queryByRole("link", { name: /chats/i })).toBeNull();
    expect(screen.getByText("Chats")).toBeTruthy();
    expect(screen.getByRole("link", { name: /interests/i }).getAttribute("href")).toBe("/app/interests");
    expect(screen.getByRole("link", { name: /alerts/i }).getAttribute("href")).toBe("/app/alerts");
  });

  it("shows unread counts on the matching inbox tab", () => {
    render(<InboxSwitcherNav active="alerts" counts={{ chatUnread: 0, likesPending: 0, alertUnread: 2 }} />);
    const alerts = screen.getByRole("link", { name: /Alerts, 2 unread alerts/i });
    expect(alerts.querySelector(".inbox-switcher-badge")?.textContent).toBe("2");
    expect(screen.getByRole("link", { name: "Chats" }).querySelector(".inbox-switcher-badge")).toBeNull();
  });

  it("keeps the active Chats tab a way back to the list from a thread", () => {
    navigation.pathname = "/app/chat/thread-1";
    render(<InboxSwitcherNav active="chats" />);
    const link = screen.getByRole("link", { name: "Chats" });
    expect(link.getAttribute("href")).toBe("/app/chat");
    expect(link.getAttribute("aria-current")).toBe("page");
  });

  it("keeps Desk preview tabs clickable when they share the same pathname", () => {
    navigation.pathname = "/desk/people/member-1";
    render(<InboxSwitcherNav active="likes" hrefFor={(tab) => `/desk/people/member-1?peek=inbox&tab=${tab}`} />);
    expect(screen.getByRole("link", { name: "Interests" }).getAttribute("aria-current")).toBe("page");
    const alerts = screen.getByRole("link", { name: "Alerts" });
    expect(alerts.getAttribute("href")).toBe("/desk/people/member-1?peek=inbox&tab=alerts");
    expect(alerts.hasAttribute("aria-current")).toBe(false);
  });
});
