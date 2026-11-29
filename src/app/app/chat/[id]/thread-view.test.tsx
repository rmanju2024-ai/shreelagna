// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ThreadView } from "./thread-view";

vi.mock("@/app/app/match/actions", () => ({
  sendPeekChat: vi.fn(async () => ({ ok: true })),
  editChatMessage: vi.fn(async () => ({ ok: true })),
  deleteChatMessage: vi.fn(async () => ({ ok: true })),
  deleteChatThread: vi.fn(async () => undefined),
}));

afterEach(cleanup);

describe("ThreadView message options", () => {
  it("lets you open Edit and Delete on your own message", () => {
    render(
      <ThreadView
        threadId="t1"
        myProfileId="me"
        canSend
        peerName="Priya"
        presence="Online now"
        online
        messages={[
          {
            id: "1",
            sender_profile_id: "me",
            body: "iji",
            created_at: "2026-09-28T10:00:00Z",
          },
        ]}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Message options" }));
    expect(screen.getByRole("menuitem", { name: "Edit" })).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: "Delete" })).toBeTruthy();
    fireEvent.click(screen.getByRole("menuitem", { name: "Edit" }));
    expect((screen.getByLabelText("Edit your note") as HTMLTextAreaElement).value).toBe("iji");
  });

  it("hides send and edit when staff is only reading", () => {
    render(
      <ThreadView
        threadId="t1"
        myProfileId="me"
        canSend={false}
        readOnly
        peerName="Priya"
        presence="Read only"
        online={false}
        messages={[
          {
            id: "1",
            sender_profile_id: "me",
            body: "iji",
            created_at: "2026-09-28T10:00:00Z",
          },
        ]}
      />,
    );
    expect(screen.queryByRole("button", { name: "Message options" })).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.getByText(/nobody is notified/i)).toBeTruthy();
  });

  it("keeps send off until there is a note, and marks Seen on the last read send", () => {
    render(
      <ThreadView
        threadId="t1"
        myProfileId="me"
        canSend
        peerName="Priya"
        presence="Last seen today, 9:40 pm"
        online={false}
        messages={[
          {
            id: "1",
            sender_profile_id: "me",
            body: "Namaskara",
            created_at: "2026-09-28T10:00:00Z",
            read_at: "2026-09-28T10:01:00Z",
          },
        ]}
      />,
    );
    expect(screen.getByLabelText("Write a message…")).toBeTruthy();
    expect(screen.getByText(/Seen/)).toBeTruthy();
    expect((screen.getByRole("button", { name: "Send" }) as HTMLButtonElement).disabled).toBe(true);
  });
});
