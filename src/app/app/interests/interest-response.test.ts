import { beforeEach, describe, expect, it, vi } from "vitest";
import { respondInterest } from "@/app/app/match/actions";

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(),
  loadInterestBlocks: vi.fn(),
  loadHouseReady: vi.fn(),
  notice: vi.fn(),
  audit: vi.fn(),
  revalidate: vi.fn(),
  requireWorkingProfile: vi.fn(async () => ({ id: "mine", listed: [{ id: "mine" }] })),
}));
vi.mock("@/lib/auth/member-gate", () => ({
  requireMemberGate: async () => ({
    supabase: await mocks.createClient(),
    me: { id: "owner", role: "member", active_profile_id: "mine" },
  }),
  loadMemberGate: async () => ({
    ok: true as const,
    supabase: await mocks.createClient(),
    me: { id: "owner", role: "member", active_profile_id: "mine" },
  }),
}));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient, createServiceClient: () => null }));
vi.mock("./interest-data", () => ({ loadInterestBlocks: mocks.loadInterestBlocks }));
vi.mock("@/lib/profile/house-ready", () => ({ loadHouseReady: mocks.loadHouseReady, viewerEmailVerified: () => true }));
vi.mock("@/lib/notify/house-notice", () => ({ recordAndDeliverNotice: mocks.notice }));
vi.mock("@/lib/desk/audit", () => ({ writeAudit: mocks.audit }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidate }));
vi.mock("next/navigation", () => ({ redirect: (href: string) => { throw new Error(href); } }));
vi.mock("@/lib/profile/working-profile", () => ({
  requireWorkingProfile: mocks.requireWorkingProfile,
}));

type TestOptions = {
  status?: string;
  createdAt?: string;
  ownerStatus?: string;
  updateResult?: { data: { id: string } | null; error: { code: string } | null };
};

function setup({
  status = "pending",
  createdAt = new Date().toISOString(),
  ownerStatus = "active",
  updateResult = { data: { id: "interest" }, error: null },
}: TestOptions = {}) {
  const updates: { patch: Record<string, unknown>; filters: [string, string][] }[] = [];
  const threads = vi.fn();
  const db = {
    from(table: string) {
      const filters: [string, string][] = [];
      let updated = false;
      return {
        select() { return this; },
        eq(column: string, value: string) { filters.push([column, value]); return this; },
        update(patch: Record<string, unknown>) {
          updated = true;
          updates.push({ patch, filters });
          return this;
        },
        insert: threads,
        maybeSingle() {
          if (table === "threads") return { data: { id: "thread" }, error: null };
          if (table === "interests") {
            return updated ? updateResult : {
              data: { id: "interest", from_profile_id: "peer", to_profile_id: "mine", status, created_at: createdAt },
              error: null,
            };
          }
          const mine = filters.some(([key, value]) => key === "id" && value === "mine");
          return {
            data: mine
              ? { id: "mine", created_by: "owner", subject_full_name: "Mine", status: ownerStatus }
              : { id: "peer", created_by: "other", subject_full_name: "Peer", status: "active" },
            error: null,
          };
        },
      };
    },
  };
  mocks.createClient.mockResolvedValue(db);
  return { updates, threads };
}

function response(decision: string, section: string | null = "received") {
  const data = new FormData();
  data.set("interest_id", "interest");
  data.set("decision", decision);
  if (section) data.set("inbox_section", section);
  return data;
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.loadInterestBlocks.mockResolvedValue({ blocked: new Set(), error: null });
  mocks.loadHouseReady.mockResolvedValue({ ready: true });
  mocks.requireWorkingProfile.mockResolvedValue({ id: "mine", listed: [{ id: "mine" }] });
});

describe("member interest responses", () => {
  it("does not expire an already-accepted interest on a stale submission", async () => {
    const { updates } = setup({ status: "accepted", createdAt: "2000-01-01" });
    await expect(respondInterest(response("declined"))).rejects.toThrow("/app/interests?error=unavailable&s=received");
    expect(updates).toEqual([]);
    expect(mocks.notice).not.toHaveBeenCalled();
    expect(mocks.revalidate).not.toHaveBeenCalled();
  });

  it("only expires a stale interest if it is still pending when the write executes", async () => {
    const { updates } = setup({ createdAt: "2000-01-01" });
    await expect(respondInterest(response("declined"))).rejects.toThrow("/app/interests?error=unavailable&s=received");
    expect(updates).toEqual([{
      patch: { status: "expired", responded_at: expect.any(String) },
      filters: [["id", "interest"], ["status", "pending"]],
    }]);
    expect(mocks.revalidate).toHaveBeenCalledWith("/app/interests");
  });

  it("rejects a response if the counterpart was blocked after the board loaded", async () => {
    const { updates, threads } = setup();
    mocks.loadInterestBlocks.mockResolvedValue({ blocked: new Set(["peer"]), error: null });
    await expect(respondInterest(response("accepted"))).rejects.toThrow("/app/interests?error=unavailable&s=received");
    expect(updates).toEqual([]);
    expect(mocks.revalidate).not.toHaveBeenCalled();
    expect(threads).not.toHaveBeenCalled();
    expect(mocks.notice).not.toHaveBeenCalled();
  });

  it("shows a retryable failure and leaves the interest untouched if block status is unavailable", async () => {
    const { updates } = setup();
    mocks.loadInterestBlocks.mockResolvedValue({ blocked: new Set(), error: { code: "temporary" } });
    await expect(respondInterest(response("declined"))).rejects.toThrow("/app/interests?error=sql&s=received");
    expect(updates).toEqual([]);
    expect(mocks.notice).not.toHaveBeenCalled();
    expect(mocks.revalidate).not.toHaveBeenCalled();
  });

  it("returns to the selected Received section with feedback after declining", async () => {
    const { updates } = setup();
    const form = response("declined");
    form.set("reason", "  not a  match ");
    await expect(respondInterest(form)).rejects.toThrow("/app/interests?result=declined&s=received");
    expect(updates[0].patch).toMatchObject({ status: "declined", decline_reason: "not a match" });
    expect(mocks.revalidate).toHaveBeenCalledWith("/app/interests");
    // "Corner cache" for the header/inbox badge is driven by /app/alerts.
    expect(mocks.revalidate).toHaveBeenCalledWith("/app/alerts");
    // Chat sidebar + thread list also depends on /app/chat.
    expect(mocks.revalidate).toHaveBeenCalledWith("/app/chat");
    expect(mocks.revalidate).toHaveBeenCalledWith("/browse");
    expect(mocks.revalidate).toHaveBeenCalledWith("/browse", "layout");
    expect(mocks.revalidate).toHaveBeenCalledWith("/browse/peer");
    expect(mocks.revalidate).toHaveBeenCalledWith("/browse/mine");
    expect(mocks.notice).toHaveBeenCalledTimes(1);
  });

  it("does not duplicate response side effects when a concurrent response wins", async () => {
    const { updates, threads } = setup({ updateResult: { data: null, error: null } });
    await expect(respondInterest(response("accepted"))).rejects.toThrow("/app/interests?error=unavailable&s=received");
    expect(updates).toHaveLength(1);
    expect(threads).not.toHaveBeenCalled();
    expect(mocks.notice).not.toHaveBeenCalled();
    expect(mocks.audit).not.toHaveBeenCalled();
    expect(mocks.revalidate).not.toHaveBeenCalled();
  });

  it("does not accept interest sent to a sibling profile on the same Gmail login", async () => {
    const { updates } = setup();
    mocks.requireWorkingProfile.mockResolvedValueOnce({
      id: "smart",
      listed: [{ id: "smart" }, { id: "mine" }],
    });
    await expect(respondInterest(response("accepted"))).rejects.toThrow("/app/interests?error=unavailable&s=received");
    expect(updates).toEqual([]);
    expect(mocks.notice).not.toHaveBeenCalled();
  });

  it("opens the accepted profile after Interests or profile-dock accept", async () => {
    const { threads } = setup();
    await expect(respondInterest(response("accepted"))).rejects.toThrow(/^\/browse\/peer\?from=likes&accepted=1$/);
    expect(threads).toHaveBeenCalledWith({ profile_a: "mine", profile_b: "peer" });
    expect(mocks.revalidate).toHaveBeenCalledWith("/app/alerts");
    expect(mocks.revalidate).toHaveBeenCalledWith("/app/chat");
    expect(mocks.revalidate).toHaveBeenCalledWith("/browse/peer");
    await expect(respondInterest(response("accepted", null))).rejects.toThrow(/^\/browse\/peer\?from=likes&accepted=1$/);
  });
});
