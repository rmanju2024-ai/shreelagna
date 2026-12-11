import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getAuth: vi.fn(),
  ensureAppUser: vi.fn(),
  createServiceClient: vi.fn(),
  getSession: vi.fn(),
  redirect: vi.fn((href: string) => {
    throw new Error(href);
  }),
}));

vi.mock("@/lib/auth/session", () => ({
  getAuth: mocks.getAuth,
  ensureAppUser: mocks.ensureAppUser,
}));
vi.mock("@/lib/supabase/server", () => ({
  createServiceClient: mocks.createServiceClient,
}));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));

import { loadMemberGate, requireMemberGate } from "./member-gate";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.createServiceClient.mockReturnValue(null);
  mocks.getSession.mockResolvedValue({ data: { session: { access_token: "tok" } } });
});

describe("loadMemberGate", () => {
  it("returns auth failure without calling ensureAppUser", async () => {
    mocks.getAuth.mockResolvedValue({ supabase: null, user: null });
    await expect(loadMemberGate()).resolves.toEqual({ ok: false, reason: "auth" });
    expect(mocks.ensureAppUser).not.toHaveBeenCalled();
  });

  it("returns account failure when app user is missing", async () => {
    const supabase = { auth: { getSession: mocks.getSession } };
    mocks.getAuth.mockResolvedValue({ supabase, user: { id: "u1", email: "a@b.c" } });
    mocks.ensureAppUser.mockResolvedValue(null);
    await expect(loadMemberGate()).resolves.toEqual({ ok: false, reason: "account" });
  });

  it("returns the service client when available", async () => {
    const supabase = { auth: { getSession: mocks.getSession } };
    const admin = { from: vi.fn() };
    mocks.getAuth.mockResolvedValue({ supabase, user: { id: "u1", email: "a@b.c" } });
    mocks.ensureAppUser.mockResolvedValue({ id: "u1", role: "member" });
    mocks.createServiceClient.mockReturnValue(admin);
    await expect(loadMemberGate()).resolves.toMatchObject({
      ok: true,
      supabase: admin,
      me: { id: "u1" },
      usingService: true,
      accessToken: "tok",
    });
  });
});

describe("requireMemberGate", () => {
  it("redirects to login on auth failure", async () => {
    mocks.getAuth.mockResolvedValue({ supabase: null, user: null });
    await expect(requireMemberGate("/app/plans")).rejects.toThrow("/login?next=%2Fapp%2Fplans");
  });

  it("redirects to account error when the member row is missing", async () => {
    const supabase = { auth: { getSession: mocks.getSession } };
    mocks.getAuth.mockResolvedValue({ supabase, user: { id: "u1", email: "a@b.c" } });
    mocks.ensureAppUser.mockResolvedValue(null);
    await expect(requireMemberGate()).rejects.toThrow("/login?error=account");
  });
});
