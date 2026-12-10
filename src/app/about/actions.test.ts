import { beforeEach, describe, expect, it, vi } from "vitest";
import { addMemberRequestNote } from "./actions";

const mocks = vi.hoisted(() => ({
  getAuth: vi.fn(),
  rpc: vi.fn(),
  refreshDesk: vi.fn(),
}));

vi.mock("@/lib/auth/session", () => ({ getAuth: mocks.getAuth }));
vi.mock("@/lib/desk/refresh", () => ({ refreshDesk: mocks.refreshDesk }));

function note(extra: Record<string, string> = {}) {
  const form = new FormData();
  form.set("id", "ticket-1");
  form.set("body", "Thanks for looking into this.");
  for (const [key, value] of Object.entries(extra)) form.set(key, value);
  return form;
}

describe("addMemberRequestNote", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.getAuth.mockResolvedValue({
      user: { id: "member" },
      supabase: { rpc: mocks.rpc },
    });
    mocks.rpc.mockResolvedValue({ data: true, error: null });
  });

  it("rejects guests and empty replies without calling the RPC", async () => {
    mocks.getAuth.mockResolvedValueOnce({ user: null, supabase: null });
    expect(await addMemberRequestNote(note())).toBe(false);
    expect(mocks.rpc).not.toHaveBeenCalled();

    expect(await addMemberRequestNote(note({ body: "   " }))).toBe(false);
    expect(await addMemberRequestNote(note({ id: "" }))).toBe(false);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("posts a reply and refreshes About, Desk, and Account", async () => {
    expect(await addMemberRequestNote(note())).toBe(true);
    expect(mocks.rpc).toHaveBeenCalledWith("reply_to_my_support_request", {
      p_ticket_id: "ticket-1",
      p_body: "Thanks for looking into this.",
    });
    expect(mocks.refreshDesk).toHaveBeenCalledWith(["/about", "/desk/tickets", "/app/account"]);
  });

  it("returns false when the RPC fails or refuses the reply", async () => {
    mocks.rpc.mockResolvedValueOnce({ data: false, error: null });
    expect(await addMemberRequestNote(note())).toBe(false);
    expect(mocks.refreshDesk).not.toHaveBeenCalled();

    mocks.rpc.mockResolvedValueOnce({ data: true, error: { message: "denied" } });
    expect(await addMemberRequestNote(note())).toBe(false);
    expect(mocks.refreshDesk).not.toHaveBeenCalled();
  });
});
