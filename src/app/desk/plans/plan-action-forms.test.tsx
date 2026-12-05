// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { GrantState, PlanActionState } from "./actions";
import { GrantPlanForm, PlanRowActions } from "./plan-action-forms";

const mocks = vi.hoisted(() => ({ update: vi.fn(), grant: vi.fn() }));
vi.mock("@/app/desk/plans/actions", () => ({ updatePlanMembership: mocks.update, grantPlan: mocks.grant }));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

const row = { id: "request", status: "pending", plan_code: "gold", profile_id: "profile" };
const catalog = [{ code: "gold", name: "Gold", months: 6, priceInr: 100 }];

describe("Desk membership controls", () => {
  it("disables competing actions while confirming and keeps the result after refresh", async () => {
    let reply!: (result: PlanActionState) => void;
    mocks.update.mockReturnValue(new Promise<PlanActionState>((resolve) => { reply = resolve; }));
    const { rerender } = render(<PlanRowActions row={row} />);

    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toBe("Updating membership…");
      expect(screen.getByRole<HTMLButtonElement>("button", { name: "Decline" }).disabled).toBe(true);
    });
    const payload = mocks.update.mock.calls[0][1] as FormData;
    expect(payload.get("plan")).toBe("gold");
    expect(payload.get("profile")).toBe("profile");

    rerender(<PlanRowActions row={{ ...row, status: "cancelled" }} />);
    reply({ ok: true, message: "Five More added to the account." });
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Five More added to the account."));
  });

  it("preserves grant fields and the retry key on error", async () => {
    const failure: GrantState = { ok: false, error: "Could not verify the membership change.", requestId: "retry-key" };
    mocks.grant.mockResolvedValue(failure);
    render(<GrantPlanForm catalog={catalog} initialRequestId="retry-key" />);

    fireEvent.change(screen.getByRole("textbox", { name: "Profile ID" }), { target: { value: "MC-IN-F-11" } });
    fireEvent.click(screen.getByRole("button", { name: "Grant plan" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe(failure.error));
    expect(screen.getByRole<HTMLInputElement>("textbox", { name: "Profile ID" }).value).toBe("MC-IN-F-11");
    fireEvent.click(screen.getByRole("button", { name: "Grant plan" }));
    await waitFor(() => expect(mocks.grant).toHaveBeenCalledTimes(2));
    expect((mocks.grant.mock.calls[1][1] as FormData).get("request_id")).toBe("retry-key");
  });
});
