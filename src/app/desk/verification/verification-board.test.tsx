// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { readVerificationFiles, reviewVerificationCase } from "./actions";
import { VerificationBoard, type VerificationLine } from "./verification-board";

vi.mock("./actions", () => ({ readVerificationFiles: vi.fn(), reviewVerificationCase: vi.fn() }));
vi.mock("@/app/desk/queue-tools", () => ({ AssignBar: () => null, SlaMark: () => null }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const row: VerificationLine = {
  id: "case", title: "Test profile", status: "in_review", statusLabel: "In review",
  when: "", assignee: "Operator", assignedTo: "operator", version: "2026-01-01T00:00:00Z",
  createdAt: null, dueAt: null, note: "", appealNote: "", profileHref: "/desk/people",
};

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe("Verification Desk", () => {
  it("only requests evidence when a case is opened, and retries a failed file lookup", async () => {
    vi.mocked(readVerificationFiles).mockResolvedValueOnce(null).mockResolvedValueOnce([{ url: "/desk/verification/file/case/one.pdf" }]);
    render(<VerificationBoard cases={[row]} staff={[]} meId="operator" />);
    expect(readVerificationFiles).not.toHaveBeenCalled();
    const opener = screen.getByRole("button", { name: "View" });
    opener.focus();
    fireEvent.click(opener);
    const dialog = within(screen.getByRole("dialog"));
    expect(document.activeElement).toBe(dialog.getByRole("button", { name: "Close" }));
    await dialog.findByText("Could not load documents.");
    fireEvent.click(dialog.getByRole("button", { name: "Retry documents" }));
    fireEvent.click(await dialog.findByRole("button", { name: /Open Document 1/i }));
    const preview = within(screen.getByRole("dialog", { name: /Document 1 preview/i }));
    expect(preview.getByTitle("Document 1").tagName).toBe("IFRAME");
    fireEvent.click(preview.getByRole("button", { name: /Back to decision/i }));
    expect(screen.queryByRole("dialog", { name: /Document 1 preview/i })).toBeNull();
    expect(dialog.getByRole<HTMLButtonElement>("button", { name: "Save decision" }).disabled).toBe(true);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it("opens a photo in-dialog and returns to the verdict form without leaving the case", async () => {
    vi.mocked(readVerificationFiles).mockResolvedValue([{ url: "/desk/verification/file/case/id.jpg" }]);
    render(<VerificationBoard cases={[row]} staff={[]} meId="operator" />);
    fireEvent.click(screen.getByRole("button", { name: "View" }));
    const dialog = within(screen.getByRole("dialog", { name: /Test profile/i }));
    fireEvent.click(await dialog.findByRole("button", { name: /Open Document 1/i }));
    const preview = within(screen.getByRole("dialog", { name: /Document 1 preview/i }));
    expect(preview.getByRole("img", { name: "Document 1" })).toBeTruthy();
    fireEvent.click(preview.getByRole("button", { name: /Back to decision/i }));
    expect(dialog.getByRole("combobox", { name: "Status" })).toBeTruthy();
    const save = dialog.getByRole<HTMLButtonElement>("button", { name: "Save decision" });
    expect(save.disabled).toBe(true);
    fireEvent.change(dialog.getByRole("combobox", { name: "Status" }), { target: { value: "approved" } });
    expect(save.disabled).toBe(false);
  });

  it("keeps the original review version and note if another staff member saves first", async () => {
    vi.mocked(readVerificationFiles).mockResolvedValue([]);
    vi.mocked(reviewVerificationCase).mockResolvedValue("stale");
    render(<VerificationBoard cases={[row]} staff={[]} meId="operator" />);
    fireEvent.click(screen.getByRole("button", { name: "View" }));
    const dialog = within(screen.getByRole("dialog"));
    const save = dialog.getByRole<HTMLButtonElement>("button", { name: "Save decision" });
    expect(save.disabled).toBe(true);
    const note = dialog.getByRole<HTMLTextAreaElement>("textbox", { name: "Note" });
    fireEvent.change(note, { target: { value: "Keep me" } });
    expect(save.disabled).toBe(false);
    fireEvent.submit(save.closest("form")!);
    await waitFor(() => expect(dialog.getByText(/This case changed/)).toBeTruthy());
    expect(vi.mocked(reviewVerificationCase).mock.calls[0][0].get("version")).toBe(row.version);
    expect(note.value).toBe("Keep me");
    expect(dialog.getByRole<HTMLButtonElement>("button", { name: "Save decision" }).disabled).toBe(true);
  });

  it("only offers staff review decisions, not member-owned statuses", async () => {
    vi.mocked(readVerificationFiles).mockResolvedValue([]);
    render(<VerificationBoard cases={[row]} staff={[]} meId="operator" />);
    fireEvent.click(screen.getByRole("button", { name: "View" }));
    const status = within(screen.getByRole("dialog")).getByRole("combobox", { name: "Status" });
    const values = within(status).getAllByRole("option").map((option) => (option as HTMLOptionElement).value);
    expect(values).toEqual(["in_review", "approved", "rejected", "expired"]);
  });

  it("blocks saving until the case is assigned to the current staff member", async () => {
    const openUnassigned: VerificationLine = { ...row, assignedTo: null, assignee: "Unassigned" };
    vi.mocked(readVerificationFiles).mockResolvedValue([]);
    render(<VerificationBoard cases={[openUnassigned]} staff={[]} meId="operator" />);
    fireEvent.click(screen.getByRole("button", { name: "View" }));
    const dialog = within(screen.getByRole("dialog"));
    expect((dialog.getByRole("button", { name: "Save decision" }) as HTMLButtonElement).disabled).toBe(true);
    expect(dialog.getByText(/Take this first/i)).toBeTruthy();
    expect(vi.mocked(reviewVerificationCase)).not.toHaveBeenCalled();
  });
});
