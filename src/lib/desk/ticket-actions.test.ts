import { beforeEach, describe, expect, it, vi } from "vitest";
import { addMemberRequestNote } from "@/app/about/actions";
import { saveTicketWork } from "@/app/desk/tickets/actions";

const { getAuth, requireDesk, rpc, writeAudit, refreshDesk } = vi.hoisted(() => ({
  getAuth: vi.fn(),
  requireDesk: vi.fn(),
  rpc: vi.fn(),
  writeAudit: vi.fn(),
  refreshDesk: vi.fn(),
}));

vi.mock("@/lib/auth/session", () => ({ getAuth }));
vi.mock("@/lib/desk/access", () => ({ requireDesk }));
vi.mock("@/lib/desk/audit", () => ({ writeAudit }));
vi.mock("@/lib/desk/refresh", () => ({ refreshDesk }));

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

beforeEach(() => {
  vi.resetAllMocks();
  getAuth.mockResolvedValue({ supabase: { rpc }, user: { id: "member", email: "member@example.test" } });
  requireDesk.mockResolvedValue({ allowed: true, supabase: { rpc }, me: { id: "staff", role: "service" } });
});

describe("ticket actions", () => {
  it("uses a single authenticated RPC for a member reply and surfaces a rejected write", async () => {
    rpc.mockResolvedValue({ data: false, error: null });
    await expect(addMemberRequestNote(form({ id: "ticket", body: "A reply" }))).resolves.toBe(false);
    expect(rpc).toHaveBeenCalledExactlyOnceWith("reply_to_my_support_request", {
      p_ticket_id: "ticket",
      p_body: "A reply",
    });
    expect(refreshDesk).not.toHaveBeenCalled();
  });

  it("checks authentication before sending a member reply", async () => {
    getAuth.mockResolvedValue({ supabase: { rpc }, user: null });
    await expect(addMemberRequestNote(form({ id: "ticket", body: "A reply" }))).resolves.toBe(false);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("can close with a public final reply and a separate private note in one call", async () => {
    rpc.mockResolvedValue({ data: "saved", error: null });
    await expect(saveTicketWork(form({
      id: "ticket", status: "done", expected_status: "new", note: "Internal only", reply: "All sorted.\nThanks!",
    }))).resolves.toBe("saved");
    expect(rpc).toHaveBeenCalledExactlyOnceWith("save_desk_ticket_work_versioned", {
      p_ticket_id: "ticket",
      p_expected_status: "new",
      p_status: "done",
      p_note: "Internal only",
      p_reply: "All sorted.\nThanks!",
    });
    expect(writeAudit).toHaveBeenCalledOnce();
    expect(refreshDesk).toHaveBeenCalledOnce();
  });

  it("does not audit or report success for a denied or unsuccessful Desk write", async () => {
    const data = form({ id: "ticket", note: "A note" });
    rpc.mockResolvedValueOnce({ data: null, error: { message: "Database rejected write" } });
    await expect(saveTicketWork(data)).resolves.toBe("failed");
    rpc.mockResolvedValueOnce({ data: "failed", error: null });
    await expect(saveTicketWork(data)).resolves.toBe("failed");
    requireDesk.mockResolvedValueOnce({ allowed: false });
    await expect(saveTicketWork(data)).resolves.toBe("failed");
    expect(rpc).toHaveBeenCalledTimes(2);
    expect(writeAudit).not.toHaveBeenCalled();
    expect(refreshDesk).not.toHaveBeenCalled();
  });

  it("reports a conflicting status without publishing the draft", async () => {
    rpc.mockResolvedValue({ data: "stale", error: null });
    await expect(saveTicketWork(form({ id: "ticket", status: "done", expected_status: "new", reply: "Final reply" }))).resolves.toBe("stale");
    expect(writeAudit).not.toHaveBeenCalled();
  });
});
