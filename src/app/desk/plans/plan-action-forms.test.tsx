// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { GrantState } from "./actions";
import { GrantPlanForm } from "./plan-action-forms";

const mocks = vi.hoisted(() => ({ grant: vi.fn() }));
vi.mock("@/app/desk/plans/actions", () => ({ grantPlan: mocks.grant }));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

const catalog = [{ code: "gold", name: "Gold", months: 6, priceInr: 100 }];

describe("Desk membership grant form", () => {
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
