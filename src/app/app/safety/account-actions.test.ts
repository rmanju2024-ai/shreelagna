import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  db: { from: vi.fn() },
  audit: vi.fn(),
  revalidate: vi.fn(),
}));
vi.mock("@/lib/auth/member-gate", () => ({
  requireMemberGate: async () => ({
    supabase: mocks.db,
    me: { id: "owner", active_profile_id: null, role: "member" },
  }),
  loadMemberGate: async () => ({
    ok: true as const,
    supabase: mocks.db,
    me: { id: "owner", active_profile_id: null, role: "member" },
  }),
}));
vi.mock("@/lib/profile/working-profile", () => ({
  requireWorkingProfile: async () => ({ id: "mine", listed: [{ id: "mine", status: "active" }] }),
}));
vi.mock("@/lib/supabase/server", () => ({ createServiceClient: () => null }));
vi.mock("@/lib/desk/audit", () => ({ writeAudit: mocks.audit }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidate }));
vi.mock("next/navigation", () => ({
  redirect: (href: string) => { throw new Error(href); },
}));

import { removeShortlistedProfile } from "@/app/app/shortlist/actions";
import { reportProfile, unblockProfile } from "./actions";

beforeEach(() => {
  vi.resetAllMocks();
});

function deletion(result: { error: null | { code: string; message: string }; data?: unknown[] }) {
  const query = {
    delete: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    select: vi.fn().mockResolvedValue(result),
    then(resolve: (value: typeof result) => void) { resolve(result); },
  };
  mocks.db.from.mockReturnValue(query);
  return query;
}

describe("list actions", () => {
  it("only deletes shortlist saves, including duplicate submissions", async () => {
    const query = deletion({ error: null });
    for (let attempt = 0; attempt < 2; attempt++) {
      await expect(removeShortlistedProfile("mine", "target")).rejects.toThrow("safety=unshortlisted");
    }
    expect(mocks.db.from).toHaveBeenCalledWith("profile_shortlists");
    expect(query.delete).toHaveBeenCalledTimes(2);
    expect(query.eq).toHaveBeenCalledWith("owner_profile_id", "mine");
    expect(query.eq).toHaveBeenCalledWith("shortlisted_profile_id", "target");
  });

  it("rejects stale forms after a profile switch", async () => {
    await expect(removeShortlistedProfile("previous", "target")).rejects.toThrow("safety=shortlist_error");
    await expect(unblockProfile("previous", "target")).rejects.toThrow("safety=unblock_error");
    expect(mocks.db.from).not.toHaveBeenCalled();
  });

  it("keeps a failed delete retryable and never retries a failed staff predicate without it", async () => {
    const query = deletion({ error: { code: "42501", message: "permission denied for column by_staff" } });
    await expect(unblockProfile("mine", "target")).rejects.toThrow("safety=unblock_error");
    expect(query.eq).toHaveBeenCalledWith("by_staff", false);
    expect(query.delete).toHaveBeenCalledTimes(1);
    expect(mocks.audit).not.toHaveBeenCalled();
  });

  it("supports older databases without the staff column", async () => {
    const query = deletion({ error: null, data: [{ blocked_profile_id: "target" }] });
    query.select.mockResolvedValueOnce({ error: { code: "42703", message: "column member_blocks.by_staff does not exist" } });
    await expect(unblockProfile("mine", "target")).rejects.toThrow("safety=unblocked");
    expect(query.delete).toHaveBeenCalledTimes(2);
    expect(mocks.audit).toHaveBeenCalledTimes(1);
  });
});

describe("reporting", () => {
  it("records the report for the working profile and takes the member to report history", async () => {
    const insert = vi.fn().mockResolvedValue({ error: null });
    mocks.db.from.mockReturnValue({ insert });
    const form = new FormData();
    form.set("category", "money_request");
    await expect(reportProfile("target", form)).rejects.toThrow("/app/safety?safety=reported");
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({
      reporter_profile_id: "mine", reported_profile_id: "target", category: "money_request",
    }));
    expect(mocks.revalidate).toHaveBeenCalledWith("/app/safety");
  });

  it("keeps failed reports on the report form", async () => {
    mocks.db.from.mockReturnValue({ insert: vi.fn().mockResolvedValue({ error: { code: "XX000" } }) });
    const form = new FormData();
    form.set("category", "harassment");
    await expect(reportProfile("target", form)).rejects.toThrow("/browse/target/report?safety=report_error");
    expect(mocks.audit).not.toHaveBeenCalled();
  });
});
