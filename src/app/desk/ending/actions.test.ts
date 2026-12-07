import { beforeEach, describe, expect, it, vi } from "vitest";
import { sendRenewAlerts } from "./actions";

const mocks = vi.hoisted(() => ({ requireDesk: vi.fn(), rpc: vi.fn(), refreshDesk: vi.fn() }));
vi.mock("@/lib/desk/access", () => ({ requireDesk: mocks.requireDesk }));
vi.mock("@/lib/desk/refresh", () => ({ refreshDesk: (...args: unknown[]) => mocks.refreshDesk(...args) }));

const guid = (n: number) => `00000000-0000-0000-0000-${n.toString(16).padStart(12, "0")}`;
const requestId = guid(999);

beforeEach(() => {
  vi.resetAllMocks();
  mocks.requireDesk.mockResolvedValue({ allowed: true, supabase: { rpc: mocks.rpc } });
});

describe("sendRenewAlerts", () => {
  it("uses one authenticated RPC and preserves each result, including missing results", async () => {
    mocks.rpc.mockResolvedValue({ error: null, data: [
      { profile_id: guid(1), outcome: "sent" },
      { profile_id: guid(2), outcome: "already_sent" },
      { profile_id: guid(3), outcome: "not_eligible" },
    ] });
    const profileIds = [guid(1), guid(2), guid(3), guid(4)];
    expect(await sendRenewAlerts({ show: "expired", requestId, profileIds: [...profileIds, guid(1)] }))
      .toEqual({ ok: true, outcomes: [
        { profileId: guid(1), outcome: "sent" },
        { profileId: guid(2), outcome: "already_sent" },
        { profileId: guid(3), outcome: "not_eligible" },
        { profileId: guid(4), outcome: "unconfirmed" },
      ] });
    expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith("send_desk_renewal_alerts", {
      p_show: "expired", p_request_id: requestId, p_profile_ids: profileIds,
    });
  });

  it("rejects oversized or malformed input instead of truncating it", async () => {
    expect(await sendRenewAlerts({ show: "both", requestId, profileIds: Array.from({ length: 21 }, (_, i) => guid(i)) }))
      .toMatchObject({ ok: false });
    expect(await sendRenewAlerts({ show: "anything", requestId, profileIds: [guid(1)] })).toMatchObject({ ok: false });
    expect(await sendRenewAlerts({ show: "both", requestId, profileIds: ["not-a-uuid"] })).toMatchObject({ ok: false });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("does not call the RPC for unauthorized staff and does not claim delivery on RPC errors", async () => {
    const input = { show: "ending", requestId, profileIds: [guid(1)] };
    mocks.requireDesk.mockResolvedValueOnce({ allowed: false });
    expect(await sendRenewAlerts(input)).toMatchObject({ ok: false });
    expect(mocks.rpc).not.toHaveBeenCalled();
    mocks.rpc.mockResolvedValue({ error: { code: "PGRST202" }, data: null });
    expect(await sendRenewAlerts(input)).toMatchObject({ ok: false });
  });
});
