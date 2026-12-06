import { requireDesk } from "@/lib/desk/access";
import {
  AUDIT_CSV_HEADERS,
  formatAuditCsvRow,
  toCsv,
} from "@/lib/desk/audit-log";
import { fetchAuditActors, fetchAuditExportBatches, parseAuditKind } from "@/lib/desk/audit-rows";
import { loadAuditSubjects, subjectKey } from "@/lib/desk/audit-subjects";
import { createServiceClient } from "@/lib/supabase/server";
import { istDayKey } from "@/lib/time/ist";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const desk = await requireDesk("/desk/audit");
  if (!desk.allowed || !desk.admin) return new Response("Forbidden", { status: 403 });
  const kind = parseAuditKind(new URL(request.url).searchParams.get("kind"));
  const db = createServiceClient() ?? desk.supabase;
  const output: ReturnType<typeof formatAuditCsvRow>[] = [];
  try {
    for await (const rows of fetchAuditExportBatches(db, undefined, kind)) {
      const [actors, subjects] = await Promise.all([fetchAuditActors(db, rows), loadAuditSubjects(db as never, rows)]);
      const actorById = new Map(actors.map((actor) => [actor.id, actor]));
      output.push(...rows.map((row) => formatAuditCsvRow(
        row, row.actor_user_id ? actorById.get(row.actor_user_id) : null,
        subjects.get(subjectKey(row.entity_type, row.entity_id)),
      )));
    }
  } catch {
    return new Response("Could not export the audit log. Please try again.", {
      status: 503,
      headers: { "Cache-Control": "no-store" },
    });
  }
  const csv = toCsv(AUDIT_CSV_HEADERS, output);
  const day = istDayKey(new Date());
  const suffix = kind === "all" ? "" : `-${kind}`;
  return new Response(`\uFEFF${csv}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="marriageconnect-audit${suffix}-${day}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
