// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import Loading from "./loading";
import { ChatSidebarSkeleton } from "./chat-sidebar";
import { InboxOpeningShell } from "./inbox-opening-shell";

afterEach(cleanup);

describe("Inbox chat opening states", () => {
  it("shows a clear premium wait in the main pane", () => {
    render(<Loading />);
    expect(screen.getByRole("status").textContent).toMatch(/Opening chats/i);
    expect(screen.getByText(/One moment/i)).toBeTruthy();
  });

  it("fills the Inbox shell immediately so Acting as is not left alone in the centre", () => {
    render(<InboxOpeningShell />);
    expect(screen.getByLabelText(/Opening chats/i)).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Opening chats" })).toBeTruthy();
    expect(screen.getByText(/Loading chats/i)).toBeTruthy();
  });

  it("shows a clear sidebar wait instead of a blank Loading label", () => {
    render(<ChatSidebarSkeleton />);
    expect(screen.getByLabelText(/Opening chats/i)).toBeTruthy();
    expect(screen.getByText(/Loading chats/i)).toBeTruthy();
    expect(screen.queryByText(/^Loading\.\.\.$/)).toBeNull();
  });
});
