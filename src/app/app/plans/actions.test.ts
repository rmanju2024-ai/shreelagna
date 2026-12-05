import { beforeEach, describe, expect, it, vi } from "vitest";
import { SALE_PLANS } from "@/lib/membership/catalog";
import { requestPlan } from "./actions";

const mocks = vi.hoisted(() => {
  const query = {
    select: vi.fn(() => query),
    eq: vi.fn(() => query),
    update: vi.fn(() => query),
    insert: vi.fn(() => query),
    maybeSingle: vi.fn(),
  };
  return {
    query,
    client: { auth: { getUser: vi.fn() }, from: vi.fn(() => query) },
    access: vi.fn(),
    plan: vi.fn(),
    audit: vi.fn(),
    revalidate: vi.fn(),
  };
});

vi.mock("@/lib/auth/session", () => ({ ensureAppUser: async () => ({ id: "owner", role: "member" }) }));
vi.mock("@/lib/desk/audit", () => ({ writeAudit: mocks.audit }));
vi.mock("@/lib/membership/load", () => ({ fetchPlanByCode: mocks.plan, loadMembership: mocks.access }));
vi.mock("@/lib/profile/working-profile", () => ({
  requireWorkingProfile: async () => ({ id: "working", listed: [{ id: "working" }] }),
}));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => mocks.client, createServiceClient: () => null }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidate }));
vi.mock("next/navigation", () => ({ redirect: (href: string) => { throw new Error(href); } }));

beforeEach(() => {
  vi.resetAllMocks();
  mocks.client.auth.getUser.mockResolvedValue({ data: { user: { id: "owner" } } });
  mocks.plan.mockImplementation((_db, code) => SALE_PLANS.find((plan) => plan.code === code));
  mocks.access.mockResolvedValue({ live: false, planCode: "gold" });
});

function request(plan = "gold", profile = "working") {
  const form = new FormData();
  form.set("plan", plan);
  form.set("profile", profile);
  return requestPlan(form);
}

describe("plan requests", () => {
  it("writes a plan renewal to the profile shown on the form", async () => {
    mocks.query.maybeSingle.mockResolvedValueOnce({ data: null }).mockResolvedValueOnce({ data: { id: "request" } });
    await expect(request()).rejects.toThrow(/^\/app\/plans$/);
    expect(mocks.query.insert).toHaveBeenCalledWith({
      user_id: "owner", profile_id: "working", plan_code: "gold", source: "request", status: "pending",
    });
    expect(mocks.audit).toHaveBeenCalledWith(expect.objectContaining({ entityId: "request" }));
    expect(mocks.revalidate).toHaveBeenCalledWith("/app/plans");
  });

  it("does not submit a stale tab's request to the newly selected profile", async () => {
    await expect(request("gold", "other")).rejects.toThrow("/app/plans?error=profile");
    expect(mocks.client.from).not.toHaveBeenCalled();
  });

  it("does not accept an add-on against an expired plan", async () => {
    await expect(request("plus5")).rejects.toThrow("/app/plans?error=unavailable");
    expect(mocks.client.from).not.toHaveBeenCalled();
  });

  it("reports a request that stopped being pending before it could be replaced", async () => {
    mocks.query.maybeSingle.mockResolvedValueOnce({ data: { id: "existing", plan_code: "silver" } })
      .mockResolvedValueOnce({ data: null });
    await expect(request()).rejects.toThrow("/app/plans?error=request");
    expect(mocks.query.eq.mock.calls.slice(-5)).toEqual([
      ["id", "existing"], ["user_id", "owner"], ["profile_id", "working"], ["status", "pending"], ["source", "request"],
    ]);
    expect(mocks.audit).not.toHaveBeenCalled();
    expect(mocks.revalidate).not.toHaveBeenCalled();
  });

  it("does not rewrite or audit a replay of the same request", async () => {
    mocks.query.maybeSingle.mockResolvedValue({ data: { id: "existing", plan_code: "gold" } });
    await expect(request()).rejects.toThrow(/^\/app\/plans$/);
    expect(mocks.query.update).not.toHaveBeenCalled();
    expect(mocks.audit).not.toHaveBeenCalled();
  });
});
