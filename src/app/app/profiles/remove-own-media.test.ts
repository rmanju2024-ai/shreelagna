import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  loadMemberGate: vi.fn(),
  writeAudit: vi.fn(),
  refreshDesk: vi.fn(),
  createServiceClient: vi.fn(),
  revalidate: vi.fn(),
  storageRemove: vi.fn(async () => ({ error: null })),
}));

vi.mock("@/lib/auth/member-gate", () => ({
  loadMemberGate: mocks.loadMemberGate,
  requireMemberGate: vi.fn(),
}));
vi.mock("@/lib/desk/audit", () => ({ writeAudit: mocks.writeAudit }));
vi.mock("@/lib/desk/refresh", () => ({ refreshDesk: mocks.refreshDesk }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(),
  createServiceClient: mocks.createServiceClient,
}));
vi.mock("@/lib/supabase/user-rest", () => ({ restInsertProfile: vi.fn() }));
vi.mock("@/lib/profile/load-form-lists", () => ({ loadFormLists: vi.fn() }));
vi.mock("next/cache", () => ({
  revalidatePath: mocks.revalidate,
  unstable_cache: (fn: unknown) => fn,
}));
vi.mock("next/server", () => ({ after: (fn: () => void) => fn() }));
vi.mock("next/navigation", () => ({
  redirect: (href: string) => {
    throw new Error(href);
  },
}));

import { removeOwnMedia } from "./actions";

function mediaQuery(result: unknown) {
  const query: Record<string, unknown> = {};
  const self = () => query;
  query.select = self;
  query.eq = self;
  query.neq = self;
  query.in = self;
  query.order = self;
  query.limit = self;
  query.update = self;
  query.delete = self;
  query.maybeSingle = async () => result;
  query.then = (resolve: (value: unknown) => void) => resolve(result);
  return query;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.createServiceClient.mockReturnValue({
    storage: { from: () => ({ remove: mocks.storageRemove }) },
  });
});

describe("removeOwnMedia", () => {
  it("rejects when the session is missing", async () => {
    mocks.loadMemberGate.mockResolvedValue({ ok: false, reason: "auth" });
    await expect(removeOwnMedia("profile", "media")).resolves.toEqual({
      ok: false,
      error: "Sign in again to change this media.",
    });
  });

  it("deletes the media row and clears storage through the service client", async () => {
    let mediaStep = 0;
    const deleteSelect = vi.fn(async () => ({ data: [{ id: "media" }], error: null }));
    const supabase = {
      from: vi.fn((table: string) => {
        if (table === "profiles") {
          return mediaQuery({
            data: { id: "profile", created_by: "owner", status: "active", subject_full_name: "A" },
            error: null,
          });
        }
        if (table === "media") {
          mediaStep += 1;
          if (mediaStep === 1) {
            return mediaQuery({
              data: {
                id: "media",
                storage_path: "owner/profile/a.jpg",
                kind: "photo",
                is_primary: false,
              },
              error: null,
            });
          }
          if (mediaStep === 2) {
            return {
              delete: () => ({
                eq: () => ({
                  eq: () => ({
                    select: deleteSelect,
                  }),
                }),
              }),
            };
          }
          return mediaQuery({ data: [], error: null });
        }
        return mediaQuery({ data: null, error: null });
      }),
      storage: { from: () => ({ remove: mocks.storageRemove }) },
    };

    mocks.createServiceClient.mockReturnValue({
      from: supabase.from,
      storage: { from: () => ({ remove: mocks.storageRemove }) },
    });
    mocks.loadMemberGate.mockResolvedValue({
      ok: true,
      supabase,
      me: { id: "owner", role: "member", email_otp_verified_at: "2026-01-01" },
      user: { id: "owner", email: "a@b.c" },
    });

    await expect(removeOwnMedia("profile", "media")).resolves.toEqual({ ok: true });
    expect(deleteSelect).toHaveBeenCalled();
    expect(mocks.storageRemove).toHaveBeenCalledWith(["owner/profile/a.jpg"]);
    expect(mocks.writeAudit).toHaveBeenCalled();
    expect(mocks.revalidate).toHaveBeenCalledWith("/app/profiles/profile");
  });

  it("reports when the delete did not remove a row", async () => {
    let mediaStep = 0;
    const supabase = {
      from: vi.fn((table: string) => {
        if (table === "profiles") {
          return mediaQuery({
            data: { id: "profile", created_by: "owner", status: "active" },
            error: null,
          });
        }
        mediaStep += 1;
        if (mediaStep === 1) {
          return mediaQuery({
            data: { id: "media", storage_path: "a.jpg", kind: "photo", is_primary: false },
            error: null,
          });
        }
        return {
          delete: () => ({
            eq: () => ({
              eq: () => ({
                select: async () => ({ data: [], error: null }),
              }),
            }),
          }),
        };
      }),
    };

    mocks.createServiceClient.mockReturnValue({
      from: supabase.from,
      storage: { from: () => ({ remove: mocks.storageRemove }) },
    });
    mocks.loadMemberGate.mockResolvedValue({
      ok: true,
      supabase,
      me: { id: "owner", role: "member", email_otp_verified_at: "2026-01-01" },
      user: { id: "owner", email: "a@b.c" },
    });

    await expect(removeOwnMedia("profile", "media")).resolves.toEqual({
      ok: false,
      error: "This file could not be removed. Please try again.",
    });
  });
});
