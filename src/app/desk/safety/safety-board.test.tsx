// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ save: vi.fn(), refresh: vi.fn(), fetch: vi.fn() }));
vi.mock("./actions", () => ({ updateSafetyCase: mocks.save }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mocks.refresh }) }));
vi.mock("@/app/desk/queue-tools", () => ({ AssignBar: () => null, SlaMark: () => null }));

import { SafetyBoard, type SafetyLine } from "./safety-board";

const first: SafetyLine = {
  id: "first", title: "Harassment", sourceStatus: "new", status: "new", statusLabel: "New", statusClass: "is-new",
  when: "Recently", assignee: "Operator", assignedTo: "operator",
  reporter: { label: "Reporter", href: null, email: null, place: null },
  reported: { label: "Reported", href: null, place: null, editHref: null },
  details: "Evidence", notes: [], createdAt: null, dueAt: null, hidden: false, blocked: false,
};
const second = { ...first, id: "second", title: "Asked for money" };
const queue = (cases = [first, second]) => <SafetyBoard cases={cases} meId="operator" staff={[]} />;
const dialog = () => within(screen.getByRole("dialog"));
const freeze = () => dialog().getByRole<HTMLInputElement>("checkbox", { name: /freeze their chat/i });
const save = () => fireEvent.submit(dialog().getByRole("button", { name: "Save" }).closest("form")!);

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("fetch", mocks.fetch);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("safety sheet", () => {
  it("only fetches on open, traps focus, and ignores results from a closed report", async () => {
    let finishFirst!: (result: Response) => void;
    mocks.fetch
      .mockImplementationOnce(() => new Promise<Response>((resolve) => { finishFirst = resolve; }))
      .mockResolvedValueOnce(Response.json({ kind: "ready", chat: null }));
    render(queue());
    expect(mocks.fetch).not.toHaveBeenCalled();
    const opener = screen.getByRole("button", { name: /Harassment/ });
    fireEvent.click(opener);
    const close = dialog().getByRole("button", { name: "Close" });
    expect(document.activeElement).toBe(close);
    expect(dialog().getByRole("status").textContent).toBe("Loading chat…");
    expect(freeze().disabled).toBe(true);
    expect(dialog().getByRole<HTMLButtonElement>("button", { name: "Save" }).disabled).toBe(true);
    fireEvent.keyDown(close, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(dialog().getByRole("checkbox", { name: /block both sides/i }));
    fireEvent.keyDown(document.activeElement!, { key: "Tab" });
    expect(document.activeElement).toBe(close);
    fireEvent.keyDown(close, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(opener);
    expect(mocks.fetch.mock.calls[0][1].signal.aborted).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: /Asked for money/ }));
    expect(await dialog().findByText("No chat between these two profiles.")).toBeTruthy();
    await act(() => finishFirst(Response.json({ kind: "ready", chat: { frozen: true, lines: [] } })));
    expect(freeze().checked).toBe(false);
    expect(mocks.fetch.mock.calls.map(([url]) => url)).toEqual([
      "/desk/safety/chat?report=first", "/desk/safety/chat?report=second",
    ]);
  });

  it("shows a retryable chat error and never submits an unknown or unchanged freeze value", async () => {
    mocks.fetch
      .mockResolvedValueOnce(Response.json({ kind: "error", frozen: null }, { status: 503 }))
      .mockResolvedValueOnce(Response.json({ kind: "ready", chat: { frozen: true, lines: [] } }));
    mocks.save.mockResolvedValue({ kind: "error" });
    render(queue([first]));
    fireEvent.click(screen.getByRole("button", { name: "View" }));
    expect((await dialog().findByRole("alert")).textContent).toMatch(/Could not load chat/);
    expect(dialog().getByRole<HTMLButtonElement>("button", { name: "Save" }).disabled).toBe(true);
    fireEvent.change(dialog().getByRole("textbox", { name: "New note" }), { target: { value: "Looked at chat" } });
    expect(dialog().getByRole<HTMLButtonElement>("button", { name: "Save" }).disabled).toBe(false);
    save();
    expect((await dialog().findByText("Could not save this report. Please try again.")).textContent).toContain("Could not save");
    expect(mocks.save.mock.calls[0][0].has("freeze_chat")).toBe(false);
    fireEvent.click(dialog().getByRole("button", { name: "Retry chat" }));
    fireEvent.click(await dialog().findByRole("button", { name: "Open chat (frozen)" }));
    expect(dialog().getByText("No messages in this chat yet.")).toBeTruthy();
    expect(freeze().checked).toBe(true);
    await act(() => save());
    expect(mocks.save.mock.calls[1][0].has("freeze_chat")).toBe(false);
    fireEvent.click(freeze());
    await act(() => save());
    expect(mocks.save.mock.calls[2][0].get("freeze_chat")).toBe("off");
  });

  it("keeps a partial save open after the report moves out of the filter and retries only failed steps", async () => {
    mocks.fetch.mockResolvedValue(Response.json({ kind: "ready", chat: null }));
    mocks.save.mockResolvedValueOnce({ kind: "partial", failed: ["block"] }).mockResolvedValueOnce({ kind: "saved" });
    const view = render(queue([first]));
    fireEvent.click(screen.getByRole("button", { name: "View" }));
    await dialog().findByText("No chat between these two profiles.");
    fireEvent.change(dialog().getByRole("combobox"), { target: { value: "resolved" } });
    fireEvent.change(dialog().getByRole("textbox", { name: "New note" }), { target: { value: "My findings" } });
    fireEvent.click(dialog().getByRole("checkbox", { name: /block both sides/i }));
    save();
    expect((await dialog().findByRole("alert")).textContent).toMatch(/profile block/);
    view.rerender(queue([]));
    expect(dialog().getByRole<HTMLInputElement>("textbox", { name: "New note" }).value).toBe("");
    await act(() => save());
    expect(mocks.save.mock.calls[1][0].get("staff_note")).toBe("");
    expect(mocks.save.mock.calls[1][0].get("block_both")).toBe("on");
    expect(mocks.save.mock.calls[1][0].get("expected_status")).toBe("resolved");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("status").textContent).toBe("Safety report saved.");
  });
});
