// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MemberSupportRequest } from "@/lib/desk/tickets";
import { SupportRequests } from "./support-requests";

vi.mock("@/app/about/actions", () => ({ addMemberRequestNote: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

afterEach(cleanup);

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
});
