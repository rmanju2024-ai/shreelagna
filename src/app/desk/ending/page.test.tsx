import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import DeskEndingPage from "./page";

const mocks = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/lib/desk/access", () => ({
  requireDesk: async () => ({ allowed: true, supabase: { rpc: mocks.rpc } }),
}));
vi.mock("@/app/desk/desk-lane", () => ({
  DeskLane: () => null,
}));

afterEach(() => vi.resetAllMocks());

describe("Desk Ending list", () => {
  it("uses the exact SQL count, clamped page and only the rows returned by the RPC", async () => {
    mocks.rpc.mockResolvedValue({
      error: null,
      data: {
        total: 2201, page: 111, asOf: "2026-03-07T07:00:00+00:00", rows: [
          {
            profileId: "00000000-0000-0000-0000-000000000001",
            endsAt: "2026-03-09T07:00:00+00:00",
            kind: "paid", planCode: "gold", planName: "Custom Gold", memberCode: "MC-01",
            subjectName: "First Profile", mobile: null, displayName: null, email: null,
          },
        ],
      },
    });
    const markup = renderToStaticMarkup(await DeskEndingPage({ searchParams: Promise.resolve({ show: "ending", page: "500" }) }));
    expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith("list_desk_renewals", { p_show: "ending", p_page: 500 });
    expect(markup).toContain("2201 ending this week");
    expect(markup).toContain("Showing 2201–2201 of 2201");
    expect(markup).toContain("Custom Gold · Ends in 2 days");
    expect(markup).toMatch(/Send alerts on this page \(1\)/);
  });

  it("does not interpret a failed database read as an empty queue", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { code: "PGRST202" } });
    const markup = renderToStaticMarkup(await DeskEndingPage({ searchParams: Promise.resolve({ show: ["ending", "expired"] }) }));
    expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith("list_desk_renewals", { p_show: "both", p_page: 1 });
    expect(markup).toContain("Could not load renewals");
    expect(markup).not.toContain("No members in this list");
  });
});
