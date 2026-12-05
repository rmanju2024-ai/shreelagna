import { beforeEach, describe, expect, it, vi } from "vitest";
import { submitContact } from "./actions";

const mocks = vi.hoisted(() => ({
  insert: vi.fn(),
  from: vi.fn(),
  ensureAppUser: vi.fn(),
  getAuth: vi.fn(),
  refreshDesk: vi.fn(),
}));

vi.mock("@/lib/auth/session", () => ({
  ensureAppUser: mocks.ensureAppUser,
  getAuth: mocks.getAuth,
}));
vi.mock("@/lib/desk/refresh", () => ({ refreshDesk: mocks.refreshDesk }));

function request(extra: Record<string, string> = {}) {
  const form = new FormData();
  for (const [key, value] of Object.entries({
    name: "Test Member", message: "I would like help with my profile.", enquiry_type: "profile", ...extra,
  })) form.set(key, value);
  return form;
}

describe("Help form", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.getAuth.mockResolvedValue({ user: null, supabase: { from: mocks.from } });
    mocks.from.mockReturnValue({ insert: mocks.insert });
    mocks.insert.mockResolvedValue({ error: null });
  });

  it("requires a way for staff to reach a guest", async () => {
    expect(await submitContact(null, request({ email: " " }))).toMatchObject({
      ok: false, fields: { email: expect.any(String), mobile: expect.any(String) },
    });
    expect(mocks.insert).not.toHaveBeenCalled();
  });

  it("reports invalid mobile input and accepts an ordinary formatted Indian number", async () => {
    expect(await submitContact(null, request({ mobile: "abc123" }))).toMatchObject({
      ok: false, fields: { mobile: expect.any(String) },
    });
    expect(mocks.insert).not.toHaveBeenCalled();
    expect(await submitContact(null, request({ mobile: "+91 98765 43210" }))).toEqual({ ok: true, tracked: false });
    expect(mocks.insert).toHaveBeenCalledWith(expect.objectContaining({ created_by: null, mobile: "+91 98765 43210" }));
  });

  it("binds the ticket to the signed-in user and never retries a failed save without ownership", async () => {
    const user = { id: "member-id", email: "member@example.test" };
    mocks.getAuth.mockResolvedValue({ user, supabase: { from: mocks.from } });
    mocks.ensureAppUser.mockResolvedValue({ id: user.id });
    mocks.insert.mockResolvedValueOnce({ error: { code: "42501" } });
    const form = request({ email: "reply@example.test", created_by: "ignored" });
    expect(await submitContact(null, form)).toMatchObject({ ok: false });
    expect(mocks.insert).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      created_by: user.id, email: "reply@example.test", enquiry_type: "profile",
    }));
    expect(await submitContact(null, form)).toEqual({ ok: true, tracked: true });
    expect(mocks.refreshDesk).toHaveBeenCalledExactlyOnceWith(expect.arrayContaining(["/about", "/desk/tickets"]));
  });
});
