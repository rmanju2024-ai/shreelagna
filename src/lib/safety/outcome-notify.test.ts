import { beforeEach, describe, expect, it, vi } from "vitest";
import { notifySafetyEnforceOutcomes } from "./outcome-notify";

const mocks = vi.hoisted(() => ({
  recordAndDeliverNotice: vi.fn(),
}));

vi.mock("@/lib/notify/house-notice", () => ({
  recordAndDeliverNotice: mocks.recordAndDeliverNotice,
}));

function dbStub(opts: {
  owners?: Record<string, string>;
  threadId?: string | null;
}) {
  return {
    from(table: string) {
      if (table === "profiles") {
        return {
          select() {
            return {
              in(_col: string, ids: string[]) {
                return Promise.resolve({
                  data: ids.map((id) => ({ id, created_by: opts.owners?.[id] ?? null })).filter((row) => row.created_by),
                });
              },
            };
          },
        };
      }
      if (table === "threads") {
        return {
          select() {
            return {
              eq() {
                return {
                  eq() {
                    return {
                      maybeSingle: () =>
                        Promise.resolve({ data: opts.threadId ? { id: opts.threadId } : null }),
                    };
                  },
                };
              },
            };
          },
        };
      }
      throw new Error(`unexpected table ${table}`);
    },
  };
}

describe("notifySafetyEnforceOutcomes", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.recordAndDeliverNotice.mockResolvedValue(undefined);
  });

  it("notifies both sides when chat is frozen, and the reported owner when the profile is hidden", async () => {
    await notifySafetyEnforceOutcomes(dbStub({
      owners: { reporter: "u-a", reported: "u-b" },
      threadId: "thread-1",
    }) as never, {
      reporterProfileId: "reporter",
      reportedProfileId: "reported",
      changes: { freeze: true, hide: true },
      failed: [],
    });

    const kinds = mocks.recordAndDeliverNotice.mock.calls.map((call) => call[1].kind);
    expect(kinds.filter((kind) => kind === "safety_chat_frozen")).toHaveLength(2);
    expect(kinds).toContain("safety_profile_hidden");
    expect(mocks.recordAndDeliverNotice.mock.calls.some((call) =>
      call[1].kind === "safety_chat_frozen" && call[1].href === "/app/chat/thread-1",
    )).toBe(true);
    expect(mocks.recordAndDeliverNotice.mock.calls.some((call) =>
      call[1].kind === "safety_profile_hidden" && call[1].userId === "u-b",
    )).toBe(true);
  });

  it("skips failed steps and never invents owners", async () => {
    await notifySafetyEnforceOutcomes(dbStub({ owners: {} }) as never, {
      reporterProfileId: "reporter",
      reportedProfileId: "reported",
      changes: { freeze: true, block: true },
      failed: ["freeze"],
    });
    expect(mocks.recordAndDeliverNotice).not.toHaveBeenCalled();
  });
});
