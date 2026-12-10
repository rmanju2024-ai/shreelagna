// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MemberSupportRequest } from "@/lib/desk/tickets";
import { SupportRequests } from "./support-requests";

const addMemberRequestNote = vi.hoisted(() => vi.fn());
const refresh = vi.hoisted(() => vi.fn());
vi.mock("@/app/about/actions", () => ({ addMemberRequestNote }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

afterEach(() => {
  cleanup();
  addMemberRequestNote.mockReset();
  refresh.mockReset();
});

const request: MemberSupportRequest = {
  id: "request",
  created_at: "2026-11-14T06:00:00Z",
  enquiry_type: "general",
  message: "Please review the new photo.",
  status: "done",
  replies: [
    { id: "a", created_at: "2026-11-14T06:01:00Z", sender: "member", body: "I uploaded it again." },
    { id: "b", created_at: "2026-11-14T06:02:00Z", sender: "staff", body: "Your photo is approved." },
  ],
};

const openRequest: MemberSupportRequest = {
  ...request,
  id: "open",
  status: "new",
  replies: [],
};

describe("Your requests", () => {
  it("keeps the final reply visible after resolution and gives focus back to the row", () => {
    render(<SupportRequests requests={[request]} />);
    const opener = screen.getByRole("button", { name: /General help/ });
    opener.focus();
    fireEvent.click(opener);
    const dialog = within(screen.getByRole("dialog"));
    expect(document.activeElement).toBe(dialog.getByRole("button", { name: "Close" }));
    expect(dialog.getByText("Your photo is approved.")).toBeTruthy();
    expect(dialog.getByText(/^Staff ·/)).toBeTruthy();
    expect(dialog.getByText(/^You ·/)).toBeTruthy();
    expect(dialog.queryByRole("textbox")).toBeNull();
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it("shows a load failure instead of the no-requests message", () => {
    render(<SupportRequests requests={[]} requestsError />);
    expect(screen.getByRole("status").textContent).toMatch(/Could not load/);
    expect(screen.queryByText(/will appear here/)).toBeNull();
  });

  it("distinguishes requests about the same topic by status and submitted time in IST", () => {
    render(<SupportRequests requests={[
      request,
      { ...request, id: "another", status: "on_hold", created_at: "2026-11-14T20:01:00Z" },
    ]} />);
    expect(screen.getByRole("button", { name: /General help Resolved.*14 Nov 2026.*11:30 am IST/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /General help Paused.*15 Nov 2026.*1:31 am IST/ })).toBeTruthy();
  });

  it("sends an open-request reply and refreshes the list", async () => {
    addMemberRequestNote.mockResolvedValueOnce(true);
    render(<SupportRequests requests={[openRequest]} />);
    fireEvent.click(screen.getByRole("button", { name: /General help/ }));
    const dialog = within(screen.getByRole("dialog"));
    fireEvent.change(dialog.getByRole("textbox", { name: /Your reply/i }), {
      target: { value: "Here is the updated photo note." },
    });
    fireEvent.click(dialog.getByRole("button", { name: /Send reply/i }));
    expect(await dialog.findByText("Reply sent.")).toBeTruthy();
    expect(addMemberRequestNote).toHaveBeenCalledTimes(1);
    const payload = addMemberRequestNote.mock.calls[0][0] as FormData;
    expect(payload.get("id")).toBe("open");
    expect(payload.get("body")).toBe("Here is the updated photo note.");
    expect(refresh).toHaveBeenCalled();
  });

  it("keeps the composer open with a failure message when the reply cannot send", async () => {
    addMemberRequestNote.mockResolvedValueOnce(false);
    render(<SupportRequests requests={[openRequest]} />);
    fireEvent.click(screen.getByRole("button", { name: /General help/ }));
    const dialog = within(screen.getByRole("dialog"));
    fireEvent.change(dialog.getByRole("textbox", { name: /Your reply/i }), {
      target: { value: "Still waiting." },
    });
    fireEvent.click(dialog.getByRole("button", { name: /Send reply/i }));
    expect(await dialog.findByText(/Could not send your reply/i)).toBeTruthy();
    expect(dialog.getByRole("textbox", { name: /Your reply/i })).toBeTruthy();
    expect(refresh).toHaveBeenCalled();
  });

  it("recovers when the reply action throws", async () => {
    addMemberRequestNote.mockRejectedValueOnce(new Error("network"));
    render(<SupportRequests requests={[openRequest]} />);
    fireEvent.click(screen.getByRole("button", { name: /General help/ }));
    const dialog = within(screen.getByRole("dialog"));
    fireEvent.change(dialog.getByRole("textbox", { name: /Your reply/i }), {
      target: { value: "Retry later." },
    });
    fireEvent.click(dialog.getByRole("button", { name: /Send reply/i }));
    expect(await dialog.findByText(/Could not send your reply/i)).toBeTruthy();
    expect(refresh).toHaveBeenCalled();
  });

  it("shows the empty state when there are no tracked requests", () => {
    render(<SupportRequests requests={[]} />);
    expect(screen.getByText(/Requests you send while signed in will appear here/i)).toBeTruthy();
  });
});
