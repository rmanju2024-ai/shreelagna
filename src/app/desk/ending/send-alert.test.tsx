// @vitest-environment jsdom

import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RenewalList } from "./send-alert";

const mocks = vi.hoisted(() => ({ send: vi.fn() }));
vi.mock("./actions", () => ({ sendRenewAlerts: mocks.send }));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

const lines = ["A", "B", "C"].map((id) => ({ profileId: id, title: `Profile ${id}`, code: id, detail: "Welcome gift" }));
const button = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });

describe("Renewal reminder controls", () => {
  it("reports partial outcomes and retries only unconfirmed profiles with the same request ID", async () => {
    mocks.send.mockResolvedValueOnce({ ok: true, outcomes: [
      { profileId: "A", outcome: "sent" },
      { profileId: "B", outcome: "not_eligible" },
      { profileId: "C", outcome: "unconfirmed" },
    ] }).mockResolvedValueOnce({ ok: true, outcomes: [{ profileId: "C", outcome: "already_sent" }] });
    const { rerender } = render(<RenewalList lines={lines} show="both" initialRequestId="request" />);

    fireEvent.click(button("Send alerts on this page (3)"));
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe(
      "1 of 3 recorded on this page. 1 no longer eligible for this filter. 1 unconfirmed; safe to retry here.",
    ));
    expect(button("Recorded").disabled).toBe(true);
    expect(button("Not eligible").disabled).toBe(true);

    rerender(<RenewalList lines={lines} show="both" initialRequestId="new-render" />);
    fireEvent.click(button("Send alerts on this page (1)"));
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe(
      "2 of 3 recorded on this page. 1 no longer eligible for this filter.",
    ));
    expect(mocks.send).toHaveBeenNthCalledWith(1, { show: "both", profileIds: ["A", "B", "C"], requestId: "request" });
    expect(mocks.send).toHaveBeenNthCalledWith(2, { show: "both", profileIds: ["C"], requestId: "request" });
    expect(button("No alerts left on this page").disabled).toBe(true);
  });

  it("recovers from a lost row response and prevents competing sends while busy", async () => {
    let reject!: () => void;
    mocks.send.mockReturnValueOnce(new Promise((_, fail) => { reject = () => fail(new Error("network")); }))
      .mockResolvedValueOnce({ ok: true, outcomes: [{ profileId: "A", outcome: "already_sent" }] });
    render(<RenewalList lines={lines.slice(0, 1)} show="ending" initialRequestId="request" />);

    fireEvent.click(button("Send alert"));
    expect(button("Send alerts on this page (1)").disabled).toBe(true);
    expect(button("Sending…").disabled).toBe(true);
    reject();
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("0 of 1 recorded"));
    fireEvent.click(button("Retry alert"));
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("1 of 1 recorded on this page."));
    expect(mocks.send).toHaveBeenNthCalledWith(2, { show: "ending", profileIds: ["A"], requestId: "request" });
  });
});
