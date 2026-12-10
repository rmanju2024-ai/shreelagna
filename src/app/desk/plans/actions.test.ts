import { beforeEach, describe, expect, it, vi } from "vitest";
import { addPlan, grantPlan, savePlan, updatePlanMembership } from "./actions";

const mocks = vi.hoisted(() => ({
  requireDesk: vi.fn(),
  rpc: vi.fn(),
  single: vi.fn(),
  audit: vi.fn(),
  notify: vi.fn(),
  refresh: vi.fn(),
  revalidate: vi.fn(),
}));
vi.mock("@/lib/desk/access", () => ({ requireDesk: mocks.requireDesk }));
vi.mock("@/lib/desk/audit", () => ({ writeAudit: mocks.audit }));
vi.mock("@/lib/desk/refresh", () => ({ refreshDesk: mocks.refresh }));
vi.mock("@/lib/membership/notify-member", () => ({ notifyMembershipOutcome: mocks.notify }));
vi.mock("@/lib/supabase/server", () => ({ createServiceClient: () => null }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidate }));

const id = "00000000-0000-0000-0000-000000000001";
const profile = "00000000-0000-0000-0000-000000000002";
const saved = {
  outcome: "applied",
  membership_id: id,
  user_id: "member",
  profile_id: profile,
  plan_code: "gold",
  plan_name: "Gold",
  notice_ends_at: "2030-07-26T14:00:00Z",
};

function form(fields: Record<string, string>) {
  const data = new FormData();
  for (const [k, v] of Object.entries(fields)) data.set(k, v);
  return data;
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.requireDesk.mockResolvedValue({
    allowed: true, admin: true, me: { id: "staff", role: "admin" }, supabase: { rpc: mocks.rpc },
  });
  mocks.rpc.mockReturnValue({ single: mocks.single });
  mocks.notify.mockResolvedValue({ ok: true });
});

describe("Desk membership actions", () => {
  it("only notifies and audits the winning confirmation using the committed end date", async () => {
    mocks.single
      .mockResolvedValueOnce({ data: saved, error: null })
      .mockResolvedValueOnce({ data: { outcome: "not_pending" }, error: null });
    const request = form({ operation: "confirm", id, plan: "gold", profile });
    expect(await updatePlanMembership(null, request)).toEqual({ ok: true, message: "Plan approved and active." });
    expect(await updatePlanMembership(null, request)).toMatchObject({ ok: false });
    expect(mocks.rpc).toHaveBeenCalledWith("write_desk_membership", {
      p_operation: "confirm", p_membership_id: id, p_expected_plan_code: "gold", p_expected_profile_id: profile,
    });
    expect(mocks.notify).toHaveBeenCalledExactlyOnceWith({
      userId: "member",
      profileId: profile,
      operation: "confirm",
      planCode: "gold",
      planName: "Gold",
      endsAt: saved.notice_ends_at,
      months: undefined,
    });
    expect(mocks.audit).toHaveBeenCalledTimes(1);
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
  });

  it("asks staff to review a changed request without applying side effects", async () => {
    mocks.single.mockResolvedValue({ data: { outcome: "request_changed" }, error: null });
    expect(await updatePlanMembership(null, form({ operation: "confirm", id, plan: "gold", profile })))
      .toEqual({ ok: false, error: "The member changed this request. Review the updated plan and profile before deciding." });
    expect(mocks.revalidate).toHaveBeenCalledWith("/desk/covers");
    expect(mocks.audit).not.toHaveBeenCalled();
    expect(mocks.notify).not.toHaveBeenCalled();
  });

  it("blocks free plan grants for non-admin staff", async () => {
    mocks.requireDesk.mockResolvedValueOnce({
      allowed: true, admin: false, me: { id: "staff", role: "service" }, supabase: { rpc: mocks.rpc },
    });
    await expect(grantPlan(null, form({ request_id: id, member: "MC-IN-F-11", plan: "plus5" })))
      .resolves.toMatchObject({ ok: false, error: "Only an admin can grant a plan." });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("retains a grant key on uncertain failure and suppresses duplicate grant side effects", async () => {
    mocks.single
      .mockResolvedValueOnce({ data: null, error: { code: "transport" } })
      .mockResolvedValueOnce({ data: { outcome: "already_granted" }, error: null });
    const request = form({ request_id: id, member: "mc in f 11", plan: "plus5" });
    const first = await grantPlan(null, request);
    expect(first).toMatchObject({ ok: false, requestId: id });
    const retry = await grantPlan(first, request);
    expect(retry).toMatchObject({ ok: true, message: "This grant was already applied. Nothing was added again." });
    expect(retry.requestId).not.toBe(id);
    expect(mocks.rpc).toHaveBeenCalledWith("write_desk_membership", {
      p_operation: "grant", p_membership_id: id, p_member_code: "MC-IN-F-11", p_expected_plan_code: "plus5",
    });
    expect(mocks.audit).not.toHaveBeenCalled();
    expect(mocks.notify).not.toHaveBeenCalled();
  });

  it("does not turn a delivery exception into a failed grant", async () => {
    mocks.single.mockResolvedValue({ data: { ...saved, plan_code: "plus5", plan_name: "Five more" }, error: null });
    mocks.notify.mockRejectedValue(new Error("delivery unavailable"));
    expect(await grantPlan(null, form({ request_id: id, member: "MC-IN-F-11", plan: "plus5" })))
      .toMatchObject({ ok: true, message: "Five More granted to the account." });
    expect(mocks.notify).toHaveBeenCalledOnce();
    expect(mocks.audit).toHaveBeenCalledOnce();
  });

  it("does not audit or report success for a failed refund write", async () => {
    mocks.single.mockResolvedValue({ data: null, error: { code: "23514" } });
    expect(await updatePlanMembership(null, form({ operation: "refund", id }))).toMatchObject({ ok: false });
    expect(mocks.audit).not.toHaveBeenCalled();
    expect(mocks.refresh).not.toHaveBeenCalled();
  });
});

describe("Desk catalog actions", () => {
  it("does not audit or report success for duplicate, missing, or failed writes", async () => {
    mocks.rpc
      .mockResolvedValueOnce({ data: "duplicate", error: null })
      .mockResolvedValueOnce({ data: "not_found", error: null })
      .mockResolvedValueOnce({ data: null, error: { code: "23514" } });
    const card = form({ code: "gold", name: "Gold", months: "6", price: "500", interest_limit: "80", featured: "on" });
    expect(await addPlan(null, card)).toEqual({ ok: false, error: "That code is already in the catalog." });
    expect(await savePlan(null, card)).toEqual({ ok: false, error: "That plan is no longer in the catalog." });
    expect(await savePlan(null, card)).toMatchObject({ ok: false });
    expect(mocks.audit).not.toHaveBeenCalled();
    expect(mocks.refresh).not.toHaveBeenCalled();
  });
});
