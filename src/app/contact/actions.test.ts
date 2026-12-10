import { beforeEach, describe, expect, it, vi } from "vitest";
import { submitContact } from "./actions";

const mocks = vi.hoisted(() => ({
  insert: vi.fn(),
  from: vi.fn(),
  ensureAppUser: vi.fn(),
  getAuth: vi.fn(),
  refreshDesk: vi.fn(),
  resolveTicketProfileStamp: vi.fn(),
}));

vi.mock("@/lib/auth/session", () => ({
  ensureAppUser: mocks.ensureAppUser,
  getAuth: mocks.getAuth,
}));
vi.mock("@/lib/desk/refresh", () => ({ refreshDesk: mocks.refreshDesk }));
vi.mock("@/lib/desk/ticket-contact", async () => {
  const actual = await vi.importActual<typeof import("@/lib/desk/ticket-contact")>("@/lib/desk/ticket-contact");
  return {
    ...actual,
    resolveTicketProfileStamp: mocks.resolveTicketProfileStamp,
  };
});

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
    mocks.resolveTicketProfileStamp.mockResolvedValue(null);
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
    expect(mocks.insert.mock.calls[0][0]).not.toHaveProperty("profile_id");
  });

  it("binds the ticket to the signed-in user and stamps the working profile separately", async () => {
    const user = { id: "member-id", email: "member@example.test", user_metadata: { full_name: "Priya Sharma" } };
    mocks.getAuth.mockResolvedValue({ user, supabase: { from: mocks.from } });
    mocks.ensureAppUser.mockResolvedValue({
      id: user.id,
      email: user.email,
      display_name: "Priya Sharma",
      active_profile_id: "profile-1",
    });
    mocks.resolveTicketProfileStamp.mockResolvedValue({
      profile_id: "profile-1",
      profile_name: "Ananya Rao",
      profile_code: "MC-IN-F-36957",
    });
    mocks.insert.mockResolvedValueOnce({ error: { code: "42501" } });
    const form = request({ email: "reply@example.test", created_by: "ignored" });
    expect(await submitContact(null, form)).toMatchObject({ ok: false });
    expect(mocks.insert).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      created_by: user.id,
      email: "reply@example.test",
      enquiry_type: "profile",
      name: "Test Member",
      profile_id: "profile-1",
      profile_name: "Ananya Rao",
      profile_code: "MC-IN-F-36957",
    }));
    expect(await submitContact(null, form)).toEqual({ ok: true, tracked: true });
    expect(mocks.refreshDesk).toHaveBeenCalledExactlyOnceWith(expect.arrayContaining(["/about", "/desk/tickets"]));
  });

  it("fills contact name from the account when the form name is blank for a signed-in member", async () => {
    const user = { id: "member-id", email: "member@example.test", user_metadata: {} };
    mocks.getAuth.mockResolvedValue({ user, supabase: { from: mocks.from } });
    mocks.ensureAppUser.mockResolvedValue({
      id: user.id,
      email: user.email,
      display_name: "Krishna Parent",
      active_profile_id: "profile-1",
    });
    mocks.resolveTicketProfileStamp.mockResolvedValue({
      profile_id: "profile-1",
      profile_name: "Ananya Rao",
      profile_code: "MC-IN-F-1",
    });
    expect(await submitContact(null, request({ name: "  " }))).toEqual({ ok: true, tracked: true });
    expect(mocks.insert).toHaveBeenCalledWith(expect.objectContaining({
      name: "Krishna Parent",
      profile_name: "Ananya Rao",
      profile_code: "MC-IN-F-1",
    }));
  });

  it("retries without profile columns when the database is still on the older schema", async () => {
    const user = { id: "member-id", email: "member@example.test", user_metadata: {} };
    mocks.getAuth.mockResolvedValue({ user, supabase: { from: mocks.from } });
    mocks.ensureAppUser.mockResolvedValue({ id: user.id, email: user.email, display_name: "Priya" });
    mocks.resolveTicketProfileStamp.mockResolvedValue({
      profile_id: "profile-1",
      profile_name: "Ananya Rao",
      profile_code: "MC-IN-F-1",
    });
    mocks.insert
      .mockResolvedValueOnce({ error: { code: "PGRST204" } })
      .mockResolvedValueOnce({ error: null });
    expect(await submitContact(null, request())).toEqual({ ok: true, tracked: true });
    expect(mocks.insert).toHaveBeenCalledTimes(2);
    expect(mocks.insert.mock.calls[1][0]).not.toHaveProperty("profile_id");
  });
});
