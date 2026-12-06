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
  it("allows a final reply, renders save failure, and keeps both drafts for a retry", async () => {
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
    fireEvent.change(dialog.getByRole("combobox", { name: "Ticket status" }), { target: { value: "done" } });
    const reply = dialog.getByRole<HTMLTextAreaElement>("textbox", { name: /Reply to member/ });
    const note = dialog.getByRole<HTMLTextAreaElement>("textbox", { name: /Private note/ });
    fireEvent.change(reply, { target: { value: "Final member reply" } });
    fireEvent.change(note, { target: { value: "Desk-only note" } });
    fireEvent.submit(dialog.getByRole("button", { name: "Save" }).closest("form")!);
    await waitFor(() => expect(dialog.getByRole("status").textContent).toMatch(/Could not save/));

    const [submission] = vi.mocked(saveTicketWork).mock.calls[0];
    expect(submission.get("status")).toBe("done");
    expect(submission.get("expected_status")).toBe("new");
    expect(submission.get("reply")).toBe("Final member reply");
    expect(submission.get("note")).toBe("Desk-only note");
    expect(reply.value).toBe("Final member reply");
    expect(note.value).toBe("Desk-only note");
  });
});
