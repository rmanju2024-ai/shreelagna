import { beforeEach, describe, expect, it, vi } from "vitest";
import { dismissHomeNotice } from "./clear-note";

const mocks = vi.hoisted(() => ({
  getAuth: vi.fn(),
  createServiceClient: vi.fn(),
  revalidatePath: vi.fn(),
  from: vi.fn(),
  update: vi.fn(),
  eq: vi.fn(),
  is: vi.fn(),
  select: vi.fn(),
  maybeSingle: vi.fn(),
}));
vi.mock("@/lib/auth/session", () => ({ getAuth: mocks.getAuth, ensureAppUser: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createServiceClient: mocks.createServiceClient }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));

const memberId = "00000000-0000-0000-0000-000000000001";
const profileId = "00000000-0000-0000-0000-000000000002";
const noticeId = "00000000-0000-0000-0000-000000000003";
const db = { from: mocks.from };

function form(kind: string, id: string, note?: string) {
  const data = new FormData();
  data.set("kind", kind);
  data.set("id", id);
  if (note !== undefined) data.set("note", note);
  return data;
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.getAuth.mockResolvedValue({ supabase: db, user: { id: memberId } });
  for (const step of [mocks.from, mocks.update, mocks.eq, mocks.is, mocks.select]) step.mockReturnValue(mocks);
  mocks.maybeSingle.mockResolvedValue({ data: { id: noticeId }, error: null });
});

describe("dismiss Home notice", () => {
  it("only marks the targeted renewal reminder read using the signed-in member's connection", async () => {
    expect(await dismissHomeNotice(null, form("renewal", noticeId))).toBeNull();
    expect(mocks.from).toHaveBeenCalledExactlyOnceWith("notices");
    expect(mocks.update).toHaveBeenCalledExactlyOnceWith({ read_at: expect.any(String) });
    expect(mocks.eq.mock.calls).toEqual([["id", noticeId], ["user_id", memberId], ["kind", "renewal_reminder"]]);
    expect(mocks.is).toHaveBeenCalledExactlyOnceWith("read_at", null);
    expect(mocks.createServiceClient).not.toHaveBeenCalled();
    expect(mocks.revalidatePath.mock.calls).toEqual([["/"], ["/app/alerts"]]);
  });

  it("matches the exact expert note shown so a staff update from another tab is preserved", async () => {
    const note = "  Original note.  ";
    mocks.maybeSingle.mockResolvedValueOnce({ data: null, error: null });
    expect(await dismissHomeNotice(null, form("expert", profileId, note))).toBeNull();
    expect(mocks.from).toHaveBeenCalledExactlyOnceWith("profiles");
    expect(mocks.update).toHaveBeenCalledExactlyOnceWith({ trust_review_note: null });
    expect(mocks.eq.mock.calls).toEqual([["id", profileId], ["created_by", memberId], ["trust_review_note", note]]);
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/");
  });

  it("does not mutate when signed out or when the notice target is invalid", async () => {
    mocks.getAuth.mockResolvedValueOnce({ supabase: null, user: null });
    expect(await dismissHomeNotice(null, form("renewal", noticeId))).toMatchObject({ error: expect.stringMatching(/Sign in/) });
    expect(await dismissHomeNotice(null, form("expert", profileId))).toMatchObject({ error: expect.any(String) });
    expect(await dismissHomeNotice(null, form("renewal", "invalid"))).toMatchObject({ error: expect.any(String) });
    expect(mocks.from).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("shows a retry message if the update fails", async () => {
    mocks.maybeSingle.mockResolvedValueOnce({ data: null, error: { message: "Temporary database error" } });
    expect(await dismissHomeNotice(null, form("renewal", noticeId))).toMatchObject({ error: expect.stringMatching(/try again/) });
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });
});
