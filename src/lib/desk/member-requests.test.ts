import { describe, expect, it, vi } from "vitest";
import { loadMemberSupportRequests } from "./member-requests";

describe("member support requests", () => {
  it("uses the current session’s projected thread without supplying identity data", async () => {
    const rows = [
      { id: "2", created_at: "2026-11-14", enquiry_type: "general", message: "Photo stuck", status: "done", replies: [] },
    ];
    const rpc = vi.fn().mockResolvedValue({ data: rows, error: null });
    await expect(loadMemberSupportRequests({ rpc })).resolves.toEqual(rows);
    expect(rpc).toHaveBeenCalledExactlyOnceWith("list_my_support_requests", { p_include_replies: true });
  });

  it("can request only ticket summaries for the account badge", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: [], error: null });
    await expect(loadMemberSupportRequests({ rpc }, false)).resolves.toEqual([]);
    expect(rpc).toHaveBeenCalledExactlyOnceWith("list_my_support_requests", { p_include_replies: false });
  });

  it("reports an unavailable schema instead of retrying or returning an empty list", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { message: "Function not found" } });
    await expect(loadMemberSupportRequests({ rpc })).rejects.toThrow("Function not found");
    expect(rpc).toHaveBeenCalledTimes(1);
  });
});
