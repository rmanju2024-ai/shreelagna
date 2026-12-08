// @vitest-environment jsdom

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import Loading from "./loading";
import { ChatSidebarSkeleton } from "./chat-sidebar";

describe("Inbox chat opening states", () => {
  it("shows a clear premium wait in the main pane", () => {
    render(<Loading />);
    expect(screen.getByRole("status").textContent).toMatch(/Opening chats/i);
    expect(screen.getByText(/usually takes a moment/i)).toBeTruthy();
  });

  it("shows a clear sidebar wait instead of a blank Loading label", () => {
    render(<ChatSidebarSkeleton />);
    expect(screen.getByLabelText(/Opening chats/i)).toBeTruthy();
    expect(screen.getByText(/Preparing your conversations/i)).toBeTruthy();
    expect(screen.queryByText(/^Loading\.\.\.$/)).toBeNull();
  });
});
