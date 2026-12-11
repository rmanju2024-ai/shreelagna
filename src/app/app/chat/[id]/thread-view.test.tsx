// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { deleteChatMessage, deleteChatThread, editChatMessage, sendPeekChat } from "@/app/app/match/actions";
import { ThreadView } from "./thread-view";

const router = vi.hoisted(() => ({ refresh: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

vi.mock("@/app/app/match/actions", () => ({
  sendPeekChat: vi.fn(),
  editChatMessage: vi.fn(async () => ({ ok: true })),
  deleteChatMessage: vi.fn(async () => ({ ok: true })),
  deleteChatThread: vi.fn(async () => ({ ok: true })),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.useRealTimers();
});

describe("ThreadView message options", () => {
  it("opens on the latest messages so the composer stays in reach", () => {
    vi.useFakeTimers();
    const messages = Array.from({ length: 12 }, (_, index) => ({
      id: String(index + 1),
      sender_profile_id: index % 2 === 0 ? "them" : "me",
      body: `Line ${index + 1}`,
      created_at: `2026-09-28T10:${String(index).padStart(2, "0")}:00Z`,
      read_at: index < 8 ? "2026-09-28T10:20:00Z" : null,
    }));
    const { container } = render(
      <ThreadView
        threadId="t1"
        myProfileId="me"
        canSend
        peerName="Priya"
        presence="Online now"
        online
        messages={messages}
      />,
    );
    const stage = container.querySelector(".salon-stage") as HTMLElement;
    let scrollTop = 0;
    Object.defineProperty(stage, "scrollHeight", { configurable: true, get: () => 2400 });
    Object.defineProperty(stage, "clientHeight", { configurable: true, get: () => 480 });
    Object.defineProperty(stage, "scrollTop", {
      configurable: true,
      get: () => scrollTop,
      set: (value: number) => {
        scrollTop = value;
      },
    });
    // Layout settle retries from scheduleChatStagePin
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(scrollTop).toBe(2400);
    expect(screen.getByLabelText("Write a message…")).toBeTruthy();
  });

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

  it("hides send and both deletion actions when staff is only reading", () => {
    render(
      <ThreadView
        threadId="t1"
        myProfileId="me"
        canSend={false}
        readOnly
        peerName="Priya"
        peerHref="/desk/profiles/priya"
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
    fireEvent.click(screen.getByRole("button", { name: "Chat menu" }));
    expect(screen.getByRole("menuitem", { name: "View profile" })).toBeTruthy();
    expect(screen.queryByRole("menuitem", { name: "Delete this chat" })).toBeNull();
    expect(screen.getByText(/this chat is read only/i)).toBeTruthy();
  });

  it("highlights staff review so sending is clearly closed", () => {
    render(
      <ThreadView
        threadId="t1"
        myProfileId="me"
        canSend={false}
        readOnly
        sendLockBanner={{
          kind: "review",
          title: "Profile in staff review",
          body: "You can still read earlier chats. New messages send again after staff mark this profile live.",
        }}
        closedNote={
          <div className="salon-closed is-review" role="status">
            <strong>Profile in staff review</strong>
            <p>You can still read earlier chats.</p>
          </div>
        }
        peerName="Priya"
        presence=""
        online={false}
        messages={[
          {
            id: "1",
            sender_profile_id: "me",
            body: "Huu",
            created_at: "2026-09-28T10:00:00Z",
          },
        ]}
      />,
    );
    expect(screen.getAllByText(/Profile in staff review/i).length).toBeGreaterThan(0);
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("shows only one Sending is closed notice when locked (not readonly + closedNote)", () => {
    render(
      <ThreadView
        threadId="t1"
        myProfileId="me"
        canSend={false}
        readOnly
        readOnlyNote="You can read this chat. Sending is closed."
        closedNote={<p className="salon-closed">You can read this chat. Sending is closed.</p>}
        peerName="Priya"
        presence=""
        online={false}
        messages={[
          {
            id: "1",
            sender_profile_id: "me",
            body: "Huu",
            created_at: "2026-09-28T10:00:00Z",
          },
        ]}
      />,
    );
    expect(screen.getAllByText(/sending is closed/i)).toHaveLength(1);
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("keeps send off until there is a note, and marks Seen on every read send", () => {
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
          {
            id: "2",
            sender_profile_id: "me",
            body: "How are you?",
            created_at: "2026-09-28T10:02:00Z",
            read_at: "2026-09-28T10:03:00Z",
          },
        ]}
      />,
    );
    expect(screen.getByLabelText("Write a message…")).toBeTruthy();
    expect(screen.getAllByText(/^Seen /)).toHaveLength(2);
    expect((screen.getByRole("button", { name: "Send" }) as HTMLButtonElement).disabled).toBe(true);
  });
});

const original = { id: "1", sender_profile_id: "me", body: "Namaskara", created_at: "2026-09-28T10:00:00Z" };
const chat = (overrides: Partial<React.ComponentProps<typeof ThreadView>> = {}) => (
  <ThreadView
    threadId="t1"
    myProfileId="me"
    canSend
    peerName="Priya"
    presence=""
    online={false}
    messages={[original]}
    {...overrides}
  />
);
const compose = () => screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Write a message…" });
function openMessageMenu() {
  fireEvent.click(screen.getByRole("button", { name: "Message options" }));
}

describe("ThreadView member flows", () => {
  it("shows a repeat send and reconciles it only by the inserted ID", async () => {
    const sent = { ...original, id: "2", created_at: "2026-09-28T10:01:00Z" };
    let resolveSend!: (value: Awaited<ReturnType<typeof sendPeekChat>>) => void;
    vi.mocked(sendPeekChat).mockImplementationOnce(() => new Promise((resolve) => { resolveSend = resolve; }));
    const { rerender } = render(chat());
    fireEvent.change(compose(), { target: { value: original.body } });
    const send = screen.getByRole<HTMLButtonElement>("button", { name: "Send" });
    fireEvent.click(send);
    expect(screen.getAllByText(original.body, { selector: ".salon-slip p" })).toHaveLength(2);
    expect(screen.getByText("Sending")).toBeTruthy();
    expect(send.disabled).toBe(true);
    fireEvent.keyDown(compose(), { key: "Enter" });
    expect(sendPeekChat).toHaveBeenCalledTimes(1);
    expect(vi.mocked(sendPeekChat).mock.calls[0]?.[0].get("body")).toBe(original.body);
    await act(async () => resolveSend({ ok: true, bounce: "/app/chat", threadId: "t1", message: sent }));
    expect(router.refresh).toHaveBeenCalledTimes(1);
    expect(screen.getAllByText(original.body, { selector: ".salon-slip p" })).toHaveLength(2);
    expect(compose().value).toBe("");
    rerender(chat({ messages: [original, sent] }));
    expect(screen.getAllByText(original.body, { selector: ".salon-slip p" })).toHaveLength(2);
    expect(screen.queryByText("Sending")).toBeNull();
  });

  it("does not submit IME confirmation or Shift+Enter and retains a failed draft", async () => {
    vi.mocked(sendPeekChat).mockRejectedValueOnce(new Error("offline"));
    render(chat({ messages: [] }));
    fireEvent.change(compose(), { target: { value: "  Kannada\nmessage  " } });
    fireEvent.keyDown(compose(), { key: "Enter", isComposing: true });
    fireEvent.keyDown(compose(), { key: "Enter", shiftKey: true });
    expect(sendPeekChat).not.toHaveBeenCalled();
    fireEvent.keyDown(compose(), { key: "Enter" });
    expect((await screen.findByRole("alert")).textContent).toContain("Couldn’t send");
    expect(compose().value).toBe("  Kannada\nmessage  ");
    expect(screen.queryByText("Sending")).toBeNull();
  });

  it("keeps a failed edit retryable and restores a separate draft when canceled", async () => {
    vi.mocked(editChatMessage).mockResolvedValueOnce({ ok: false });
    render(chat());
    fireEvent.change(compose(), { target: { value: "Separate draft" } });
    openMessageMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: "Edit" }));
    const edit = screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Edit your note" });
    fireEvent.change(edit, { target: { value: "Edited note" } });
    fireEvent.click(screen.getByRole("button", { name: "Save edit" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Couldn’t save");
    expect(edit.value).toBe("Edited note");
    fireEvent.click(screen.getByRole("button", { name: "Cancel edit" }));
    expect(compose().value).toBe("Separate draft");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("rolls back a failed message deletion and refreshes a successful retry", async () => {
    vi.mocked(deleteChatMessage).mockResolvedValueOnce({ ok: false });
    render(chat());
    openMessageMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: "Delete" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Couldn’t delete the message");
    expect(screen.getByText(original.body)).toBeTruthy();
    openMessageMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: "Delete" }));
    expect(screen.getByText("This message was deleted")).toBeTruthy();
    await waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(1));
  });

  it("keeps a failed conversation deletion open and returns to Chats on retry", async () => {
    vi.mocked(deleteChatThread).mockResolvedValueOnce({ ok: false });
    render(chat({ readOnly: true, readOnlyNote: "This chat is read only.", canDeleteThread: true }));
    fireEvent.click(screen.getByRole("button", { name: "Chat menu" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Delete this chat" }));
    const dialog = within(screen.getByRole("dialog"));
    fireEvent.click(dialog.getByRole("button", { name: "Delete conversation" }));
    expect((await dialog.findByRole("alert")).textContent).toContain("Couldn’t delete the conversation");
    expect(router.replace).not.toHaveBeenCalled();
    fireEvent.click(dialog.getByRole("button", { name: "Delete conversation" }));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/app/chat", { scroll: false }));
  });

  it("does not offer message edits or deletes when the chat is frozen", () => {
    render(chat({ frozen: true, canSend: false }));
    expect(screen.queryByRole("button", { name: "Message options" })).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Chat menu" }));
    expect(screen.getByRole("menuitem", { name: "Delete this chat" })).toBeTruthy();
  });

  it("keeps the unread divider after the receipt refresh and clears hidden search", () => {
    const incoming = { ...original, id: "2", sender_profile_id: "them", body: "A new note" };
    const { rerender } = render(chat({ messages: [original, incoming] }));
    expect(screen.getByText("New messages")).toBeTruthy();
    rerender(chat({ messages: [original, { ...incoming, read_at: "2026-09-28T10:01:00Z" }] }));
    expect(screen.getByText("New messages")).toBeTruthy();
    const searchToggle = screen.getByRole("button", { name: "Search in this chat" });
    fireEvent.click(searchToggle);
    fireEvent.change(screen.getByRole("textbox", { name: "Search this chat" }), { target: { value: "new" } });
    expect(screen.getByText(original.body).closest("li")?.style.opacity).toBe("0.35");
    fireEvent.click(searchToggle);
    expect(screen.getByText(original.body).closest("li")?.style.opacity).toBe("");
  });
});
