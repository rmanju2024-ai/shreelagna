import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  loadMemberGate: vi.fn(),
  createServiceClient: vi.fn(),
  revalidateInboxBadges: vi.fn(),
  userFrom: vi.fn(),
  serviceFrom: vi.fn(),
  serviceUpdate: vi.fn(),
}));

vi.mock("@/lib/auth/member-gate", () => ({
  loadMemberGate: mocks.loadMemberGate,
  requireMemberGate: vi.fn(),
}));
vi.mock("@/lib/supabase/server", () => ({
  createServiceClient: mocks.createServiceClient,
  createClient: vi.fn(),
}));
vi.mock("@/lib/notices/revalidate-inbox-badges", () => ({
  revalidateInboxBadges: mocks.revalidateInboxBadges,
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

import { markPeekRead } from "./actions";

describe("markPeekRead", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.loadMemberGate.mockResolvedValue({
      ok: true,
      supabase: { from: mocks.userFrom },
      me: { id: "user-1", active_profile_id: "me" },
      user: { id: "user-1" },
    });
    mocks.userFrom.mockImplementation((table: string) => {
      if (table !== "threads") throw new Error(`unexpected user table ${table}`);
      return {
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: { profile_a: "me", profile_b: "them" } }),
          }),
        }),
      };
    });
    const updateChain = {
      eq: vi.fn(() => updateChain),
      neq: vi.fn(() => updateChain),
      is: vi.fn(async () => ({ error: null })),
    };
    mocks.serviceUpdate.mockReturnValue(updateChain);
    mocks.serviceFrom.mockReturnValue({ update: mocks.serviceUpdate });
    mocks.createServiceClient.mockReturnValue({ from: mocks.serviceFrom });
  });

  it("marks peer messages read through the service client so RLS cannot block Inbox clear", async () => {
    const data = new FormData();
    data.set("thread_id", "thread-1");
    data.set("to_profile_id", "them");
    expect(await markPeekRead(data)).toEqual({ ok: true });
    expect(mocks.createServiceClient).toHaveBeenCalled();
    expect(mocks.serviceFrom).toHaveBeenCalledWith("messages");
    expect(mocks.serviceFrom).toHaveBeenCalledWith("notices");
    expect(mocks.serviceUpdate).toHaveBeenCalledWith({ read_at: expect.any(String) });
    expect(mocks.revalidateInboxBadges).toHaveBeenCalled();
  });
});
