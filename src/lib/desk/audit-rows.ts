import type { SupabaseClient } from "@supabase/supabase-js";
import { AUDIT_EXPORT_LIMIT, type AuditActor, type AuditEventRow } from "@/lib/desk/audit-log";

type Db = Pick<SupabaseClient, "from">;
const COLUMNS = "id, at, actor_user_id, actor_role, action, entity_type, entity_id, metadata";
const STAFF_ROLES = ["service", "admin"];
export const AUDIT_EXPORT_BATCH = 100;

function events(db: Db, count?: "exact") {
  return db.from("audit_events").select(COLUMNS, { count })
    .in("actor_role", STAFF_ROLES).neq("entity_type", "ticket")
    .order("at", { ascending: false }).order("id", { ascending: false });
}

export async function fetchAuditActors(db: Db, rows: AuditEventRow[]) {
  const ids = [...new Set(rows.flatMap((row) => row.actor_user_id ? [row.actor_user_id] : []))];
  if (!ids.length) return [];
  const { data, error } = await db.from("app_users").select("id, display_name, email, role").in("id", ids);
  if (error) throw new Error(error.message);
  return (data ?? []) as AuditActor[];
}

export async function fetchAuditPage(db: Db, from: number, to: number) {
  const { data, error, count } = await events(db, "exact").range(from, to);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as AuditEventRow[];
  return { rows, total: count ?? rows.length, actors: await fetchAuditActors(db, rows) };
}

export async function* fetchAuditExportBatches(db: Db, maximum = AUDIT_EXPORT_LIMIT) {
  let cursor: AuditEventRow | undefined;
  for (let remaining = maximum; remaining > 0;) {
    const size = Math.min(remaining, AUDIT_EXPORT_BATCH);
    let query = events(db);
    if (cursor) {
      query = query.or(`at.lt.${cursor.at},and(at.eq.${cursor.at},id.lt.${cursor.id})`);
    }
    const { data, error } = await query.limit(size);
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as AuditEventRow[];
    if (!rows.length) return;
    yield rows;
    remaining -= rows.length;
    if (rows.length < size) return;
    cursor = rows.at(-1);
  }
}
