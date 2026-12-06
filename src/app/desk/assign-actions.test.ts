import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireDesk: vi.fn(),
  from: vi.fn(),
  select: vi.fn(),
  selectEq: vi.fn(),
  maybeSingle: vi.fn(),
  update: vi.fn(),
  eq: vi.fn(),
  is: vi.fn(),
  updateSelect: vi.fn(),
  updateMaybe: vi.fn(),
  staffSelect: vi.fn(),
  staffEq: vi.fn(),
  staffMaybe: vi.fn(),
  writeAudit: vi.fn(),
  refreshDesk: vi.fn(),
}));
vi.mock("@/lib/desk/access", () => ({ requireDesk: mocks.requireDesk }));
vi.mock("@/lib/desk/audit", () => ({ writeAudit: mocks.writeAudit }));
vi.mock("@/lib/desk/refresh", () => ({ refreshDesk: mocks.refreshDesk }));
vi.mock("@/lib/supabase/server", () => ({ createServiceClient: () => ({ from: mocks.from }) }));
import { assignDeskWork } from "./assign-actions";

function claim(kind = "ticket", extra: Record<string, string> = {}) {
  const data = new FormData();
  data.set("kind", kind);
  data.set("id", "row");
  for (const [key, value] of Object.entries(extra)) data.set(key, value);
  return assignDeskWork(data);
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.requireDesk.mockResolvedValue({ allowed: true, admin: false, me: { id: "staff", role: "service" } });
  mocks.from.mockImplementation((table: string) => {
    if (table === "app_users") {
      return { select: mocks.staffSelect };
    }
    return { select: mocks.select, update: mocks.update };
  });
  mocks.select.mockReturnValue({ eq: mocks.selectEq });
  mocks.selectEq.mockReturnValue({ maybeSingle: mocks.maybeSingle });
  mocks.update.mockReturnValue({ eq: mocks.eq });
  mocks.eq.mockReturnValue({ is: mocks.is, select: mocks.updateSelect });
  mocks.is.mockReturnValue({ select: mocks.updateSelect });
  mocks.updateSelect.mockReturnValue({ maybeSingle: mocks.updateMaybe });
  mocks.staffSelect.mockReturnValue({ eq: mocks.staffEq });
  mocks.staffEq.mockReturnValue({ maybeSingle: mocks.staffMaybe });
  mocks.maybeSingle.mockResolvedValue({ data: { id: "row", status: "new", assigned_to: null }, error: null });
  mocks.updateMaybe.mockResolvedValue({ data: { id: "row" }, error: null });
  mocks.staffMaybe.mockResolvedValue({ data: { id: "peer", role: "service" }, error: null });
});

describe("Desk queue claim", () => {
  it("only updates an unassigned open row and records the successful claim", async () => {
    expect(await claim("verification")).toBe("claimed");
    expect(mocks.from).toHaveBeenCalledWith("profile_verification_cases");
    expect(mocks.update).toHaveBeenCalledWith({ assigned_to: "staff" });
    expect(mocks.eq).toHaveBeenCalledWith("id", "row");
    expect(mocks.is).toHaveBeenCalledWith("assigned_to", null);
    expect(mocks.writeAudit).toHaveBeenCalledOnce();
    expect(mocks.refreshDesk).toHaveBeenCalledWith(["/desk/verification"]);
  });

  it("does not claim a closed case or a row another staff member already owns", async () => {
    mocks.maybeSingle.mockResolvedValueOnce({ data: { id: "row", status: "approved", assigned_to: null }, error: null });
    expect(await claim("verification")).toBe("changed");
    expect(mocks.update).not.toHaveBeenCalled();

    mocks.maybeSingle.mockResolvedValueOnce({ data: { id: "row", status: "new", assigned_to: "other" }, error: null });
    expect(await claim()).toBe("changed");
    expect(mocks.writeAudit).not.toHaveBeenCalled();
    expect(mocks.refreshDesk).not.toHaveBeenCalled();
  });

  it("does not report success when the claim races another staff member", async () => {
    mocks.updateMaybe.mockResolvedValue({ data: null, error: null });
    expect(await claim()).toBe("changed");
    expect(mocks.writeAudit).not.toHaveBeenCalled();
  });

  it("does not update without staff access or a known queue", async () => {
    expect(await claim("constructor")).toBe("failed");
    mocks.requireDesk.mockResolvedValue({ allowed: false, admin: false });
    expect(await claim()).toBe("failed");
    expect(mocks.from).not.toHaveBeenCalled();
  });
});

describe("Desk admin routing", () => {
  beforeEach(() => {
    mocks.requireDesk.mockResolvedValue({ allowed: true, admin: true, me: { id: "boss", role: "admin" } });
  });

  it("lets an admin assign or reassign any open row to another staff member", async () => {
    mocks.maybeSingle.mockResolvedValue({ data: { id: "row", status: "new", assigned_to: "other" }, error: null });
    expect(await claim("ticket", { assignee: "peer" })).toBe("assigned");
    expect(mocks.staffMaybe).toHaveBeenCalled();
    expect(mocks.update).toHaveBeenCalledWith({ assigned_to: "peer" });
    expect(mocks.is).not.toHaveBeenCalled();
    expect(mocks.writeAudit).toHaveBeenCalledWith(expect.objectContaining({
      metadata: expect.objectContaining({ assignedTo: "peer", from: "other", route: true }),
    }));
    expect(mocks.refreshDesk).toHaveBeenCalledWith(["/desk/tickets"]);
  });

  it("rejects non-admin routing and unknown assignees", async () => {
    mocks.requireDesk.mockResolvedValue({ allowed: true, admin: false, me: { id: "staff", role: "service" } });
    expect(await claim("ticket", { assignee: "peer" })).toBe("failed");
    expect(mocks.update).not.toHaveBeenCalled();

    mocks.requireDesk.mockResolvedValue({ allowed: true, admin: true, me: { id: "boss", role: "admin" } });
    mocks.staffMaybe.mockResolvedValueOnce({ data: { id: "member", role: "member" }, error: null });
    expect(await claim("ticket", { assignee: "member" })).toBe("failed");
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("does not route closed cases", async () => {
    mocks.maybeSingle.mockResolvedValue({ data: { id: "row", status: "done", assigned_to: "other" }, error: null });
    expect(await claim("ticket", { assignee: "peer" })).toBe("changed");
    expect(mocks.update).not.toHaveBeenCalled();
  });
});
