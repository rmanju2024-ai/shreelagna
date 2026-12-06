import type { SupabaseClient } from "@supabase/supabase-js";
import { AUDIT_EXPORT_LIMIT, type AuditActor, type AuditEventRow } from "@/lib/desk/audit-log";

type Db = Pick<SupabaseClient, "from">;
const COLUMNS = "id, at, actor_user_id, actor_role, action, entity_type, entity_id, metadata";
const STAFF_ROLES = ["service", "admin"];
export const AUDIT_EXPORT_BATCH = 100;
export const AUDIT_KIND_FILTERS = ["all", "profile", "media", "membership", "safety", "verification", "staff"] as const;
export type AuditKindFilter = (typeof AUDIT_KIND_FILTERS)[number];

function events(db: Db, count?: "exact", kind: AuditKindFilter = "all") {
  let query = db.from("audit_events").select(COLUMNS, { count })
    .in("actor_role", STAFF_ROLES).neq("entity_type", "ticket");
  if (kind === "profile") query = query.or("action.like.profile.%,action.eq.contact.reveal");
  else if (kind === "media") query = query.like("action", "media.%");
  else if (kind === "membership") query = query.or("action.like.membership.%,action.like.plan.%");
  else if (kind === "safety") query = query.like("action", "safety.%");
  else if (kind === "verification") query = query.like("action", "verification.%");
  else if (kind === "staff") query = query.like("action", "staff.%");
  return query.order("at", { ascending: false }).order("id", { ascending: false });
}

export function parseAuditKind(value: unknown): AuditKindFilter {
  return AUDIT_KIND_FILTERS.includes(value as AuditKindFilter) ? (value as AuditKindFilter) : "all";
}

export async function fetchAuditActors(db: Db, rows: AuditEventRow[]) {
  const ids = [...new Set(rows.flatMap((row) => row.actor_user_id ? [row.actor_user_id] : []))];
  if (!ids.length) return [];
  const { data, error } = await db.from("app_users").select("id, display_name, email, role").in("id", ids);
  if (error) throw new Error(error.message);
  return (data ?? []) as AuditActor[];
}

export async function fetchAuditPage(db: Db, from: number, to: number, kind: AuditKindFilter = "all") {
  const { data, error, count } = await events(db, "exact", kind).range(from, to);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as AuditEventRow[];
  return { rows, total: count ?? rows.length, actors: await fetchAuditActors(db, rows) };
}

export async function* fetchAuditExportBatches(db: Db, maximum = AUDIT_EXPORT_LIMIT, kind: AuditKindFilter = "all") {
  let cursor: AuditEventRow | undefined;
  for (let remaining = maximum; remaining > 0;) {
    const size = Math.min(remaining, AUDIT_EXPORT_BATCH);
    let query = events(db, undefined, kind);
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
