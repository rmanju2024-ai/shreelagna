import { describe, expect, it, vi } from "vitest";
import { AUDIT_EXPORT_BATCH, fetchAuditExportBatches } from "./audit-rows";

describe("Desk audit export pagination", () => {
  const at = "2026-12-05T05:30:00+00:00";

  function mockExport() {
    const query = {
      select: vi.fn().mockReturnThis(),
      in: vi.fn().mockReturnThis(),
      neq: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      or: vi.fn().mockReturnThis(),
      limit: vi.fn(),
    };
    const db = { from: vi.fn().mockReturnValue(query) };
    return { client: db as unknown as Parameters<typeof fetchAuditExportBatches>[0], query };
  }

  it("uses the last timestamp and ID to continue through events with the same timestamp", async () => {
    const { client, query } = mockExport();
    const key = (n: number) => `00000000-0000-0000-0000-${String(n).padStart(12, "0")}`;
    const first = Array.from({ length: AUDIT_EXPORT_BATCH }, (_, i) => ({ id: key(102 - i), at }));
    const second = [{ id: key(2), at }, { id: key(1), at }];
    query.limit.mockResolvedValueOnce({ data: first }).mockResolvedValueOnce({ data: second });
    const rows = [];
    for await (const batch of fetchAuditExportBatches(client, 102)) rows.push(...batch);
    expect(rows.map((row) => row.id)).toEqual([...first, ...second].map((row) => row.id));
    expect(query.limit.mock.calls).toEqual([[100], [2]]);
    expect(query.or).toHaveBeenCalledExactlyOnceWith(`at.lt.${at},and(at.eq.${at},id.lt.${key(3)})`);
  });

  it("fails the export when a batch cannot be read instead of returning a partial file", async () => {
    const { client, query } = mockExport();
    query.limit.mockResolvedValueOnce({ data: Array.from({ length: AUDIT_EXPORT_BATCH }, (_, i) => ({ id: String(i), at })) })
      .mockResolvedValueOnce({ error: { message: "Unavailable" } });
    const batches = fetchAuditExportBatches(client, AUDIT_EXPORT_BATCH + 1);
    expect((await batches.next()).done).toBe(false);
    await expect(batches.next()).rejects.toThrow("Unavailable");
  });
});
