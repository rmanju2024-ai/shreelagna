import { createClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireDesk: vi.fn(),
  createServiceClient: vi.fn(),
  cachedStaffRoster: vi.fn(),
  writeAudit: vi.fn(),
  refreshDesk: vi.fn(),
}));
vi.mock("@/lib/desk/access", () => ({ requireDesk: mocks.requireDesk }));
vi.mock("@/lib/supabase/server", () => ({ createServiceClient: mocks.createServiceClient }));
vi.mock("@/lib/desk/cached", () => ({ cachedStaffRoster: mocks.cachedStaffRoster }));
vi.mock("@/lib/desk/audit", () => ({ writeAudit: mocks.writeAudit }));
vi.mock("@/lib/desk/refresh", () => ({ refreshDesk: mocks.refreshDesk }));

import { loadSafetyQueue } from "./queue";
import { GET } from "./chat/route";
import { updateSafetyCase } from "./actions";

const ID = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const A = "11111111-1111-1111-1111-111111111111";
const B = "22222222-2222-2222-2222-222222222222";
const parties = { reporter_profile_id: B, reported_profile_id: A };

function dbMock(reply: (table: string, url: URL, init?: RequestInit) => Response) {
  const fetcher = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    return reply(url.pathname.split("/").at(-1)!, url, init);
  });
  const db = createClient("https://safety-test.invalid", "test-key", {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: fetcher },
  });
  mocks.createServiceClient.mockReturnValue(db);
  return { db, fetcher };
}

function json(body: unknown, status = 200, headers?: HeadersInit) {
  return Response.json(body, { status, headers });
}

function howMany(fetcher: ReturnType<typeof dbMock>["fetcher"], table: string) {
  return fetcher.mock.calls.filter(([url]) => new URL(String(url)).pathname.endsWith(`/${table}`)).length;
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.requireDesk.mockResolvedValue({ allowed: true, me: { id: "staff", role: "service" } });
  mocks.cachedStaffRoster.mockResolvedValue([{ id: "staff", display_name: "On duty" }]);
});

describe("safety queue reads", () => {
  it("uses a stable paginated query and batches queue data without reading any chat", async () => {
    const { db, fetcher } = dbMock((table, url) => {
      if (table === "safety_reports") {
        expect(url.searchParams.get("or")).toBe("(status.eq.new,status.is.null)");
        expect(url.searchParams.get("order")).toBe("created_at.asc,id.asc");
        expect(url.searchParams.get("offset")).toBe("20");
        expect(url.searchParams.get("limit")).toBe("20");
        return json([{ id: ID, ...parties, status: null, assigned_to: "staff" }], 200, { "content-range": "20-20/21" });
      }
      if (table === "profiles") return json([
        { id: A, subject_full_name: "Reported", status: "hidden", created_by: "owner-a" },
        { id: B, subject_full_name: "Reporter", created_by: "owner-b" },
      ]);
      if (table === "safety_notes") return json([{ id: "note", report_id: ID, body: "Reviewed", created_by: "staff" }]);
      if (table === "app_users") {
        expect(url.searchParams.get("id")).toBe("in.(owner-a,owner-b)");
        return json([{ id: "owner-b", email: "reporter@example.invalid" }]);
      }
      if (table === "member_blocks") {
        expect(url.searchParams.get("by_staff")).toBe("eq.true");
        expect(url.searchParams.get("or")).toContain(`blocker_profile_id.eq.${A},blocked_profile_id.eq.${B}`);
        return json([
          { blocker_profile_id: A, blocked_profile_id: B },
          { blocker_profile_id: B, blocked_profile_id: A },
        ]);
      }
      throw new Error(`Unexpected read: ${table}`);
    });
    const result = await loadSafetyQueue(db, "new", 20, 39);
    expect(result.count).toBe(21);
    expect(result.cases[0]).toMatchObject({
      sourceStatus: null, status: "new", assignee: "On duty", hidden: true, blocked: true,
      notes: [{ body: "Reviewed", by: "On duty" }],
      reporter: { email: "reporter@example.invalid" },
    });
    expect(fetcher).toHaveBeenCalledTimes(5);
  });

  it("falls back only for legacy assignment, block and note schemas", async () => {
    const { db, fetcher } = dbMock((table, url) => {
      if (table === "safety_reports") {
        if (url.searchParams.get("select")?.includes("assigned_to")) {
          return json({ code: "42703", message: "column safety_reports.assigned_to does not exist" }, 400);
        }
        return json([{ id: ID, ...parties, staff_note: "Old staff note", reviewed_by: "former-staff" }]);
      }
      if (table === "member_blocks" && url.searchParams.has("by_staff")) {
        return json({ code: "42703", message: "column member_blocks.by_staff does not exist" }, 400);
      }
      if (table === "safety_notes") return json({ code: "PGRST205", message: "table safety_notes does not exist" }, 404);
      if (table === "app_users") return json([{ id: "former-staff", display_name: "Previous owner" }]);
      return json([]);
    });
    const result = await loadSafetyQueue(db, "", 0, 19);
    expect(result.cases[0]).toMatchObject({
      assignedTo: null, notes: [{ body: "Old staff note", by: "Previous owner" }],
    });
    expect(howMany(fetcher, "safety_reports")).toBe(2);
    expect(howMany(fetcher, "member_blocks")).toBe(2);
  });

  it("keeps database failures distinct from empty and out-of-range pages", async () => {
    const failure = dbMock(() => json({ code: "42501", message: "permission denied" }, 403));
    await expect(loadSafetyQueue(failure.db, "", 0, 19)).rejects.toMatchObject({ code: "42501" });
    expect(failure.fetcher).toHaveBeenCalledOnce();
    const exhausted = dbMock(() => json({ code: "PGRST103", message: "invalid range" }, 416));
    await expect(loadSafetyQueue(exhausted.db, "resolved", 20, 39)).resolves.toMatchObject({ outOfRange: true, cases: [] });
    const empty = dbMock(() => json([], 200, { "content-range": "*/0" }));
    await expect(loadSafetyQueue(empty.db, "", 0, 19)).resolves.toMatchObject({ outOfRange: false, count: 0, cases: [] });
    expect(mocks.cachedStaffRoster).not.toHaveBeenCalled();
  });
});

describe("safety chat reads", () => {
  const request = () => new Request(`https://test.invalid/desk/safety/chat?report=${ID}&reported=untrusted`);

  it("does not construct a database client for non-staff", async () => {
    mocks.requireDesk.mockResolvedValue({ allowed: false });
    expect((await GET(request())).status).toBe(403);
    expect(mocks.createServiceClient).not.toHaveBeenCalled();
  });

  it("uses the report pair, sorts the latest eight lines, and redacts removed messages", async () => {
    dbMock((table, url) => {
      if (table === "safety_reports") {
        expect(url.searchParams.get("id")).toBe(`eq.${ID}`);
        return json([parties]);
      }
      if (table === "threads") {
        expect(url.searchParams.get("profile_a")).toBe(`eq.${A}`);
        expect(url.searchParams.get("profile_b")).toBe(`eq.${B}`);
        return json([{ id: "thread", frozen: true }]);
      }
      if (table === "messages") {
        expect(url.searchParams.get("limit")).toBe("8");
        return json([
          { body: "redact me", deleted_at: "2026-03-01", sender_profile_id: A },
          { body: "Earlier", sender_profile_id: B },
        ]);
      }
      return json([{ id: B, subject_full_name: "Reporter" }, { id: A, subject_full_name: "Flagged" }]);
    });
    const response = await GET(request());
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    const body = await response.text();
    expect(body).not.toContain("redact me");
    expect(JSON.parse(body)).toMatchObject({
      kind: "ready",
      chat: { frozen: true, lines: [{ body: "Earlier", who: "Reporter · Raised the report" }, { body: "(removed by sender)" }] },
    });
  });

  it("reports history read errors without guessing the freeze state", async () => {
    dbMock((table) => {
      if (table === "safety_reports") return json([parties]);
      if (table === "threads") return json([{ id: "thread", frozen: true }]);
      return json({ code: "42501", message: "permission denied" }, 403);
    });
    const response = await GET(request());
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ kind: "error", frozen: true });
  });
});

describe("safety review writes", () => {
  function form(input: Record<string, string> = {}) {
    const data = new FormData();
    for (const [k, v] of Object.entries({ id: ID, status: "resolved", expected_status: "new", ...input })) data.set(k, v);
    return data;
  }

  it("does not touch enforcement when status is stale or no matching report remains", async () => {
    let reads = 0;
    const { fetcher } = dbMock((table, url, init) => {
      expect(table).toBe("safety_reports");
      if (!init?.method || init.method === "GET") {
        reads += 1;
        return json([{ assigned_to: "staff" }]);
      }
      expect(url.searchParams.get("status")).toBe("eq.new");
      return json([]);
    });
    expect(await updateSafetyCase(form({ freeze_chat: "on" }))).toEqual({ kind: "stale" });
    expect(reads).toBe(1);
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(mocks.writeAudit).not.toHaveBeenCalled();
  });

  it("leaves all enforcement untouched on a status-only save", async () => {
    const { fetcher } = dbMock((table, url, init) => {
      expect(table).toBe("safety_reports");
      if (!init?.method || init.method === "GET") return json([{ assigned_to: "staff" }]);
      expect(url.searchParams.get("status")).toBe("is.null");
      return json([parties]);
    });
    expect(await updateSafetyCase(form({ expected_status: "" }))).toEqual({ kind: "saved" });
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(mocks.refreshDesk).toHaveBeenCalledOnce();
  });

  it("blocks review writes until the current staff member owns the report", async () => {
    dbMock((table) => {
      expect(table).toBe("safety_reports");
      return json([{ assigned_to: null }]);
    });
    expect(await updateSafetyCase(form())).toEqual({ kind: "unassigned" });
    dbMock((table) => {
      expect(table).toBe("safety_reports");
      return json([{ assigned_to: "other" }]);
    });
    expect(await updateSafetyCase(form())).toEqual({ kind: "held" });
    expect(mocks.writeAudit).not.toHaveBeenCalled();
  });

  it("returns partial failure rather than retrying a forbidden staff-block removal without its filter", async () => {
    const { fetcher } = dbMock((table, url, init) => {
      if (table === "safety_reports") {
        if (!init?.method || init.method === "GET") return json([{ assigned_to: "staff" }]);
        return json([parties]);
      }
      if (table === "member_blocks") {
        expect(init?.method).toBe("DELETE");
        expect(url.searchParams.get("by_staff")).toBe("eq.true");
        return json({ code: "42501", message: "permission denied" }, 403);
      }
      return new Response(null, { status: 204 });
    });
    expect(await updateSafetyCase(form({ block_both: "off", staff_note: "Reviewed" }))).toEqual({
      kind: "partial", failed: ["block"],
    });
    expect(howMany(fetcher, "member_blocks")).toBe(1);
    expect(howMany(fetcher, "safety_notes")).toBe(1);
    expect(mocks.refreshDesk).toHaveBeenCalledOnce();
    expect(mocks.writeAudit).toHaveBeenCalledWith(expect.objectContaining({
      metadata: expect.objectContaining({ status: "resolved", block: false, failed: ["block"] }),
    }));
  });
});
