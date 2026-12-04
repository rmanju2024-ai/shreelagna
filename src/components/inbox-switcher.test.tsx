// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { InboxSwitcherNav } from "./inbox-switcher";

vi.mock("next/navigation", () => ({
  usePathname: () => "/app/chat",
}));

afterEach(cleanup);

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
    expect(screen.getByText("Alerts").parentElement?.textContent).toContain("2");
    expect(screen.getByText("Chats").parentElement?.textContent).not.toContain("2");
  });
});
