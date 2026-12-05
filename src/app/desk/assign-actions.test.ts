import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireDesk: vi.fn(),
  from: vi.fn(),
  update: vi.fn(),
  eq: vi.fn(),
  is: vi.fn(),
  select: vi.fn(),
  maybeSingle: vi.fn(),
  writeAudit: vi.fn(),
  refreshDesk: vi.fn(),
}));
vi.mock("@/lib/desk/access", () => ({ requireDesk: mocks.requireDesk }));
vi.mock("@/lib/desk/audit", () => ({ writeAudit: mocks.writeAudit }));
vi.mock("@/lib/desk/refresh", () => ({ refreshDesk: mocks.refreshDesk }));
vi.mock("@/lib/supabase/server", () => ({ createServiceClient: () => ({ from: mocks.from }) }));
import { assignDeskWork } from "./assign-actions";

function claim(kind = "ticket") {
  const data = new FormData();
  data.set("kind", kind);
  data.set("id", "row");
  return assignDeskWork(data);
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.requireDesk.mockResolvedValue({ allowed: true, me: { id: "staff", role: "service" } });
  mocks.from.mockReturnValue({ update: mocks.update });
  mocks.update.mockReturnValue({ eq: mocks.eq });
  mocks.eq.mockReturnValue({ is: mocks.is });
  mocks.is.mockReturnValue({ select: mocks.select });
  mocks.select.mockReturnValue({ maybeSingle: mocks.maybeSingle });
});

describe("Desk queue claim", () => {
  it("only updates an unassigned row and records the successful claim", async () => {
    mocks.maybeSingle.mockResolvedValue({ data: { id: "row" }, error: null });
    expect(await claim("verification")).toBe("claimed");
    expect(mocks.from).toHaveBeenCalledWith("profile_verification_cases");
    expect(mocks.update).toHaveBeenCalledWith({ assigned_to: "staff" });
    expect(mocks.eq).toHaveBeenCalledWith("id", "row");
    expect(mocks.is).toHaveBeenCalledWith("assigned_to", null);
    expect(mocks.writeAudit).toHaveBeenCalledOnce();
    expect(mocks.refreshDesk).toHaveBeenCalledWith(["/desk/verification"]);
  });

  it("does not report success or audit a row another staff member already claimed", async () => {
    mocks.maybeSingle.mockResolvedValue({ data: null, error: null });
    expect(await claim()).toBe("changed");
    expect(mocks.writeAudit).not.toHaveBeenCalled();
    expect(mocks.refreshDesk).not.toHaveBeenCalled();
  });

  it("does not update without staff access or a known queue", async () => {
    expect(await claim("constructor")).toBe("failed");
    mocks.requireDesk.mockResolvedValue({ allowed: false });
    expect(await claim()).toBe("failed");
    expect(mocks.from).not.toHaveBeenCalled();
  });
});
