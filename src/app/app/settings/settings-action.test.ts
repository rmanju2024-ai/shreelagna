import { beforeEach, describe, expect, it, vi } from "vitest";
import { savePrivacy, saveProfileSettings } from "@/app/app/match/actions";
import { PROFILE_SETTINGS_COLUMNS } from "@/lib/match/profile-settings";

const mocks = vi.hoisted(() => ({ createClient: vi.fn(), audit: vi.fn(), revalidate: vi.fn() }));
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
vi.mock("@/lib/desk/audit", () => ({ writeAudit: mocks.audit }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidate }));
vi.mock("next/navigation", () => ({ redirect: (href: string) => { throw new Error(href); } }));

type SettingsDbResult = {
  data: Record<string, unknown> | null;
  error: { code: string; message: string } | null;
};

function setup({
  legacy = [] as string[],
  row = { id: "mine", status: "active", created_by: "owner", ...Object.fromEntries(PROFILE_SETTINGS_COLUMNS.map((column) => [column, null])) } as Record<string, unknown>,
  readError = null as SettingsDbResult["error"],
  updateResult = { data: { status: "hidden" }, error: null } as SettingsDbResult,
} = {}) {
  const reads: string[][] = [];
  const writes: { payload: Record<string, unknown>; filters: [string, string][] }[] = [];
  mocks.createClient.mockResolvedValue({
    from(table: string) {
      expect(table).toBe("profiles");
      const filters: [string, string][] = [];
      let columns: string[];
      let write = false;
      return {
        select(value: string) { columns = value.split(", "); return this; },
        eq(column: string, value: string) { filters.push([column, value]); return this; },
        update(payload: Record<string, unknown>) { writes.push({ payload, filters }); write = true; return this; },
        maybeSingle(): SettingsDbResult {
          expect(filters).toContainEqual(["created_by", "owner"]);
          if (write) return updateResult;
          reads.push(columns);
          if (readError) return { data: null, error: readError };
          const missing = legacy.find((column) => columns.includes(column));
          if (missing) return { data: null, error: { code: "42703", message: `column profiles.${missing} does not exist` } };
          if (!filters.every(([column, value]) => row[column] === value)) {
            return { data: null, error: null };
          }
          return { data: Object.fromEntries(columns.map((column) => [column, row[column]])), error: null };
        },
      };
    },
  });
  return { reads, writes };
}

function submission() {
  const form = new FormData();
  form.set("profile_id", "mine");
  form.set("contact_release_mode", "never");
  return form;
}

beforeEach(() => vi.resetAllMocks());

describe("Settings save action", () => {
  it("writes only available columns and audits a confirmed pause", async () => {
    const { reads, writes } = setup({ legacy: ["hide_from_cities", "hide_details_until_accept"] });
    const form = submission();
    form.set("pause_status", "active");
    form.set("pause_profile", "on");
    await expect(saveProfileSettings(null, form)).resolves.toEqual({ kind: "saved", status: "hidden" });
    expect(reads).toHaveLength(3);
    expect(writes).toHaveLength(1);
    expect(writes[0].payload).not.toHaveProperty("hide_from_cities");
    expect(writes[0].payload).not.toHaveProperty("hide_details_until_accept");
    expect(writes[0].payload).toMatchObject({ status: "hidden", contact_release_mode: "never", hide_from_communities: [] });
    expect(writes[0].filters).toEqual([["id", "mine"], ["created_by", "owner"], ["status", "active"]]);
    expect(mocks.audit).toHaveBeenCalledOnce();
    expect(mocks.revalidate).toHaveBeenCalledWith("/app/settings");
  });

  it("does not claim success or audit a pause when an intervening status change prevents the write", async () => {
    const { writes } = setup({ updateResult: { data: null, error: null } });
    const form = submission();
    form.set("pause_status", "active");
    form.set("pause_profile", "on");
    await expect(saveProfileSettings(null, form)).resolves.toMatchObject({ kind: "error", message: expect.stringContaining("status changed") });
    expect(writes[0].filters).toContainEqual(["status", "active"]);
    expect(mocks.audit).not.toHaveBeenCalled();
    expect(mocks.revalidate).not.toHaveBeenCalled();
  });

  it("keeps marriage-fixed and Closed privacy controls read only", async () => {
    for (const status of ["married", "banned"] as const) {
      vi.resetAllMocks();
      const { writes } = setup({
        row: {
          id: "mine",
          status,
          created_by: "owner",
          ...Object.fromEntries(PROFILE_SETTINGS_COLUMNS.map((column) => [column, null])),
        },
      });
      await expect(saveProfileSettings(null, submission())).resolves.toMatchObject({
        kind: "error",
        message: expect.stringMatching(/Privacy settings are view only/i),
      });
      expect(writes).toEqual([]);
      expect(mocks.audit).not.toHaveBeenCalled();
    }
  });

  it("does not reinterpret permission failures or touch another owner's profile", async () => {
    const failure = setup({ readError: { code: "42501", message: "permission denied for hide_from_cities" } });
    await expect(saveProfileSettings(null, submission())).resolves.toMatchObject({ kind: "error" });
    expect(failure.reads).toHaveLength(1);
    expect(failure.writes).toEqual([]);
    const otherOwner = setup();
    const form = submission();
    form.set("profile_id", "other");
    await expect(saveProfileSettings(null, form)).resolves.toMatchObject({ kind: "error" });
    expect(otherOwner.writes).toEqual([]);
  });

  it("retains the two-field legacy privacy form without clearing unrelated settings", async () => {
    const { writes } = setup();
    const form = new FormData();
    form.set("profile_id", "mine");
    form.set("hide_last_seen", "on");
    await expect(savePrivacy(form)).rejects.toThrow(/^\/app\/settings$/);
    expect(writes[0].payload).toEqual({ hide_last_seen: true, hide_photo_until_accept: false });
  });
});
