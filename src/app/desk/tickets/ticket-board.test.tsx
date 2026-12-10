// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TicketBoard } from "./ticket-board";
import { saveTicketWork } from "./actions";

vi.mock("@/app/desk/queue-tools", () => ({ AssignBar: () => null }));
vi.mock("./actions", () => ({ saveTicketWork: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
  usePathname: () => "/desk/tickets",
  useSearchParams: () => new URLSearchParams("open=ticket"),
}));

afterEach(cleanup);

describe("Desk ticket", () => {
  it("keeps Save off until status or text changes, then allows a final reply and keeps drafts on failure", async () => {
    vi.mocked(saveTicketWork).mockResolvedValue("failed");
    render(
      <TicketBoard
        historyId="ticket"
        tickets={[]}
        extra={{ id: "ticket", name: "Sender", status: "new", owner_verified: true, assigned_to: "operator" }}
        notes={[]}
        replies={[]}
        meId="operator"
      >
        {null}
      </TicketBoard>,
    );

    const dialog = within(screen.getByRole("dialog"));
    const save = dialog.getByRole<HTMLButtonElement>("button", { name: "Save" });
    expect(save.disabled).toBe(true);

    fireEvent.change(dialog.getByRole("combobox", { name: "Ticket status" }), { target: { value: "done" } });
    expect(save.disabled).toBe(false);

    const reply = dialog.getByRole<HTMLTextAreaElement>("textbox", { name: /Reply to member/ });
    const note = dialog.getByRole<HTMLTextAreaElement>("textbox", { name: /Private note/ });
    fireEvent.change(reply, { target: { value: "Final member reply" } });
    fireEvent.change(note, { target: { value: "Desk-only note" } });
    fireEvent.submit(save.closest("form")!);
    await waitFor(() => expect(dialog.getByRole("status").textContent).toMatch(/Could not save/));

    const [submission] = vi.mocked(saveTicketWork).mock.calls[0];
    expect(submission.get("status")).toBe("done");
    expect(submission.get("expected_status")).toBe("new");
    expect(submission.get("reply")).toBe("Final member reply");
    expect(submission.get("note")).toBe("Desk-only note");
    expect(reply.value).toBe("Final member reply");
    expect(note.value).toBe("Desk-only note");
  });

  it("enables Save from a private note alone", () => {
    render(
      <TicketBoard
        historyId="ticket"
        tickets={[]}
        extra={{ id: "ticket", name: "Sender", status: "new", owner_verified: true, assigned_to: "operator" }}
        notes={[]}
        replies={[]}
        meId="operator"
      >
        {null}
      </TicketBoard>,
    );

    const dialog = within(screen.getByRole("dialog"));
    const save = dialog.getByRole<HTMLButtonElement>("button", { name: "Save" });
    expect(save.disabled).toBe(true);
    fireEvent.change(dialog.getByRole("textbox", { name: /Private note/ }), { target: { value: "Follow up tomorrow" } });
    expect(save.disabled).toBe(false);
  });

  it("shows Sent by and Profile as separate facts", () => {
    render(
      <TicketBoard
        historyId="ticket"
        tickets={[]}
        extra={{
          id: "ticket",
          name: "Priya Sharma",
          status: "new",
          owner_verified: true,
          assigned_to: "operator",
          profile_id: "profile-1",
          profile_name: "Ananya Rao",
          profile_code: "MC-IN-F-36957",
        }}
        notes={[]}
        replies={[]}
        meId="operator"
      >
        {null}
      </TicketBoard>,
    );

    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByText("Sent by").closest("div")?.textContent).toContain("Priya Sharma");
    const profile = dialog.getByRole("link", { name: "Ananya Rao · MC-IN-F-36957" });
    expect(profile.getAttribute("href")).toBe("/desk/people?open=profile-1&peek=profile");
  });
});
