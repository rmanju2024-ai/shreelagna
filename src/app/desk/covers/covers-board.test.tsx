// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PlanActionState } from "@/app/desk/plans/actions";
import { CoversBoard, type CoverRow } from "./covers-board";

const mocks = vi.hoisted(() => ({
  update: vi.fn(),
  grant: vi.fn(),
  replace: vi.fn(),
  params: new URLSearchParams(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mocks.replace }),
  usePathname: () => "/desk/covers",
  useSearchParams: () => mocks.params,
}));

vi.mock("@/app/desk/plans/actions", () => ({
  updatePlanMembership: mocks.update,
  grantPlan: mocks.grant,
}));

vi.mock("@/app/desk/plans/plan-action-forms", () => ({
  GrantPlanForm: () => <div>Grant form</div>,
}));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  mocks.params = new URLSearchParams();
});

const pendingRow: CoverRow = {
  id: "req-1",
  user_id: "user",
  profile_id: "profile",
  member_code: "MC-IN-F-1",
  email: "a@b.com",
  display_name: "Priya",
  plan_code: "gold",
  plan_name: "Gold",
  plan_price: "6 mo · ₹100",
  source: "request",
  status: "pending",
  cover_state: "pending",
  created_at: "2026-03-01T00:00:00Z",
  ends_at: null,
  note: null,
  replaces_live: false,
};

const liveRow: CoverRow = {
  ...pendingRow,
  id: "live-1",
  status: "active",
  cover_state: "active",
  ends_at: "2026-09-01T00:00:00Z",
};

const catalog = [
  { code: "gold", name: "Gold", months: 6, priceInr: 100 },
  { code: "silver", name: "Silver", months: 3, priceInr: 50 },
];

beforeEach(() => {
  Object.defineProperty(globalThis, "crypto", {
    value: { randomUUID: () => "11111111-1111-4111-8111-111111111111" },
    configurable: true,
  });
});

describe("Covers board popups", () => {
  it("opens Approve and Reject pop-up actions for waiting covers", async () => {
    let reply!: (result: PlanActionState) => void;
    mocks.update.mockReturnValue(new Promise<PlanActionState>((resolve) => { reply = resolve; }));
    mocks.params = new URLSearchParams("open=req-1");
    render(
      <CoversBoard rows={[pendingRow]} catalog={catalog} admin={false} grantRequestId="grant-1" listFailed={false} />,
    );

    expect(screen.getByRole("dialog", { name: "Priya" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Approve" }));
    fireEvent.click(screen.getByRole("button", { name: "Approve" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Updating membership…"));
    expect((mocks.update.mock.calls[0][1] as FormData).get("operation")).toBe("confirm");
    reply({ ok: true, message: "Plan approved and active." });
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Plan approved and active."));
  });

  it("offers Extend, Exchange, Refund and Save note for live covers", async () => {
    mocks.params = new URLSearchParams("open=live-1");
    render(
      <CoversBoard rows={[liveRow]} catalog={catalog} admin listFailed={false} grantRequestId="grant-1" />,
    );

    expect(screen.getByRole("button", { name: "Extend" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Exchange" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Refund" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Save note" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Exchange" }));
    expect(screen.getByRole("heading", { name: "Exchange plan" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    fireEvent.click(screen.getByRole("button", { name: "Refund" }));
    expect(screen.getByRole("heading", { name: "Refund / cancel" })).toBeTruthy();
  });

  it("routes Open actions through the open query", () => {
    render(
      <CoversBoard rows={[pendingRow]} catalog={catalog} admin={false} grantRequestId="grant-1" listFailed={false} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Open actions" }));
    expect(mocks.replace).toHaveBeenCalledWith("/desk/covers?open=req-1", { scroll: false });
  });
});
