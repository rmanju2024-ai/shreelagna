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
  when: "", assignee: "Unassigned", assignedTo: null, version: "2026-01-01T00:00:00Z",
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
    expect((await dialog.findByRole("link", { name: "Document 1" })).getAttribute("href")).toBe("/desk/verification/file/case/one.pdf");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it("keeps the original review version and note if another staff member saves first", async () => {
    vi.mocked(readVerificationFiles).mockResolvedValue([]);
    vi.mocked(reviewVerificationCase).mockResolvedValue("stale");
    render(<VerificationBoard cases={[row]} staff={[]} meId="operator" />);
    fireEvent.click(screen.getByRole("button", { name: "View" }));
    const dialog = within(screen.getByRole("dialog"));
    const note = dialog.getByRole<HTMLTextAreaElement>("textbox", { name: "Note" });
    fireEvent.change(note, { target: { value: "Keep me" } });
    fireEvent.submit(dialog.getByRole("button", { name: "Save decision" }).closest("form")!);
    await waitFor(() => expect(dialog.getByText(/This case changed/)).toBeTruthy());
    expect(vi.mocked(reviewVerificationCase).mock.calls[0][0].get("version")).toBe(row.version);
    expect(note.value).toBe("Keep me");
    expect(dialog.getByRole<HTMLButtonElement>("button", { name: "Save decision" }).disabled).toBe(true);
  });
});
