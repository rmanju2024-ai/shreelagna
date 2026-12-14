import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AlertsFeed } from "./alerts-feed";
import type { AlertRow } from "./alerts-list";

const mocks = vi.hoisted(() => ({ from: vi.fn(), working: vi.fn(), getBlocked: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({
  getAuth: async () => ({ supabase: { from: mocks.from }, user: { id: "member" } }),
  ensureAppUser: async () => ({ id: "member" }),
}));
vi.mock("@/lib/profile/working-profile", () => ({ requireWorkingProfile: mocks.working }));
vi.mock("@/lib/safety/blocked", () => ({ loadBlockedProfileIds: mocks.getBlocked }));
vi.mock("@/lib/supabase/server", () => ({ createServiceClient: () => null }));
vi.mock("./alerts-list", () => ({ AlertsList: () => null }));

const baseNotice = {
  kind: "profile_view",
  title: "Visitor",
  body: "Visitor viewed your profile",
  created_at: "2026-12-05T05:10:32+00:00",
  read_at: null,
  href: null,
  match_profile_id: "visitor",
  for_profile_id: "active",
};

function fakeNotices({
  legacy = false,
  accepted = false,
  declined = false,
  size = 0,
  failed = false,
} = {}) {
  const rows = size ? Array.from({ length: size }, (_, i) => ({ ...baseNotice, id: `alert-${i}` })) : [
    { ...baseNotice, id: "working" },
    { ...baseNotice, id: "other", for_profile_id: "other-profile" },
    { ...baseNotice, id: "legacy", for_profile_id: null },
    { ...baseNotice, id: "blocked", match_profile_id: "unlisted-blocked" },
    { ...baseNotice, id: "chat", kind: "chat" },
  ];
  const queries: ReturnType<typeof makeQuery>[] = [];
  function makeQuery() {
    let scoped = false;
    let withoutChat = false;
    let start = 0;
    let end = Infinity;
    const query = {
      select: vi.fn(() => query),
      eq: vi.fn((key: string, value: string) => {
        if (key === "for_profile_id" && value === "active") scoped = true;
        return query;
      }),
      neq: vi.fn((key: string, value: string) => { withoutChat = key === "kind" && value === "chat"; return query; }),
      gte: vi.fn(() => query),
      or: vi.fn(() => query),
      order: vi.fn(() => query),
      range: vi.fn((from: number, to: number) => { start = from; end = to + 1; return query; }),
      then: (resolve: (result: unknown) => void) => resolve(failed
        ? { error: { code: "503", message: "Unavailable" }, data: null }
        : legacy && scoped
        ? { error: { code: "42703", message: "for_profile_id does not exist" }, data: null }
        : {
            error: null,
            data: rows.filter((row) => (!scoped || row.for_profile_id === "active") && (!withoutChat || row.kind !== "chat")).slice(start, end),
          }),
    };
    return query;
  }
  mocks.from.mockImplementation((table: string) => {
    if (table === "notices") {
      const query = makeQuery();
      queries.push(query);
      return query;
    }
    if (table === "profiles") return {
      select: () => ({
        in: async () => ({ data: [{ id: "visitor", status: "active", subject_full_name: "New Name", hide_photo_until_accept: true }] }),
      }),
    };
    if (table === "media") return {
      select: () => ({ eq: () => ({ eq: () => ({ in: () => ({
        order: async () => ({ data: [{ profile_id: "visitor", storage_path: "visitor/portrait.jpg" }] }),
      }) }) }) }),
    };
    if (table === "interests") {
      const interestRows = [
        ...(accepted
          ? [{ from_profile_id: "visitor", to_profile_id: "active", status: "accepted", created_at: "2026-12-01T00:00:00Z" }]
          : []),
        ...(declined
          ? [{ from_profile_id: "active", to_profile_id: "visitor", status: "declined", created_at: "2026-12-01T00:00:00Z" }]
          : []),
      ];
      return {
        select: () => ({
          or: async () => ({ data: interestRows }),
        }),
      };
    }
    throw new Error(`Unexpected query: ${table}`);
  });
  return queries;
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.working.mockResolvedValue({ id: "active", listed: [{ id: "active" }, { id: "other-profile" }] });
  mocks.getBlocked.mockResolvedValue(new Set(["unlisted-blocked"]));
});
afterEach(() => vi.unstubAllEnvs());

describe("Alerts feed scope", () => {
  it("only loads the working profile, preserves unread state and excludes blocked, chat, and login leftovers", async () => {
    const queries = fakeNotices();
    const { props } = await AlertsFeed();
    const alerts = props.alerts as AlertRow[];
    expect(alerts.map(({ id }) => id)).toEqual(["working"]);
    expect(alerts[0]).toMatchObject({ unread: true, href: "/browse/visitor?from=alerts", name: "New" });
    expect(queries[0].eq).toHaveBeenCalledWith("user_id", "member");
    expect(queries[0].eq).toHaveBeenCalledWith("for_profile_id", "active");
    expect(queries[0].order.mock.calls).toEqual([
      ["created_at", { ascending: false }],
      ["id", { ascending: false }],
    ]);
  });

  it("still reads the legacy schema without a target profile column", async () => {
    const queries = fakeNotices({ legacy: true });
    const { props } = await AlertsFeed();
    expect(queries).toHaveLength(2);
    expect(queries[1].or).not.toHaveBeenCalled();
    expect((props.alerts as AlertRow[]).map(({ id }) => id)).toContain("legacy");
  });

  it("only sends an acceptance-gated portrait URL to the browser for an accepted pair", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.test");
    fakeNotices();
    const hidden = (await AlertsFeed()).props.alerts as AlertRow[];
    expect(hidden[0].photo).toBeNull();

    fakeNotices({ accepted: true });
    const accepted = (await AlertsFeed()).props.alerts as AlertRow[];
    expect(accepted[0].photo).toBe("https://example.test/storage/v1/object/public/profile-media/visitor/portrait.jpg");
  });

  it("removes Open profile after that person declined the interest", async () => {
    fakeNotices({ declined: true });
    const alerts = (await AlertsFeed()).props.alerts as AlertRow[];
    expect(alerts[0]).toMatchObject({ id: "working", href: null, name: "New" });
  });

  it("pages notice history in capped batches so alerts stay bounded", async () => {
    const queries = fakeNotices({ size: 250 });
    const { props } = await AlertsFeed();
    // Two pages × 100 rows — enough history without scanning the whole notices table.
    expect(props.alerts).toHaveLength(200);
    expect(queries.map((query) => query.range.mock.calls[0])).toEqual([
      [0, 99],
      [100, 199],
    ]);
  });

  it("distinguishes a failed load from an empty inbox", async () => {
    fakeNotices({ failed: true });
    expect((await AlertsFeed()).props).toMatchObject({ loadFailed: true, alerts: [] });
  });
});
