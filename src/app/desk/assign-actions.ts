"use server";

import type { LooseDb } from "@/lib/db/loose-db";
import { requireDesk } from "@/lib/desk/access";
import { writeAudit } from "@/lib/desk/audit";
import { canClaimDeskWork, type DeskClaimKind } from "@/lib/desk/claim";
import { refreshDesk } from "@/lib/desk/refresh";
import { createServiceClient } from "@/lib/supabase/server";

const TABLES = {
  ticket: { table: "tickets", path: "/desk/tickets" },
  safety: { table: "safety_reports", path: "/desk/safety" },
  verification: { table: "profile_verification_cases", path: "/desk/verification" },
  profile: { table: "profiles", path: "/desk/profiles" },
} as const;

type ClaimResult = "claimed" | "assigned" | "changed" | "failed";

async function isAssignableStaff(
  db: LooseDb,
  id: string,
) {
  const { data, error } = await db.from("app_users")
    .select("id, role")
    .eq("id", id)
    .maybeSingle();
  if (error || !data) return false;
  return data.role === "service" || data.role === "admin";
}

export async function assignDeskWork(formData: FormData): Promise<ClaimResult> {
  const desk = await requireDesk();
  if (!desk.allowed) return "failed";
  const kind = String(formData.get("kind") ?? "") as DeskClaimKind;
  const id = String(formData.get("id") ?? "");
  const requested = String(formData.get("assignee") ?? "").trim();
  if (!id || !Object.hasOwn(TABLES, kind)) return "failed";
  const target = TABLES[kind];
  const db = createServiceClient() ?? desk.supabase;
  const { data: row, error: loadError } = await db.from(target.table)
    .select("id, status, assigned_to").eq("id", id).maybeSingle();
  if (loadError || !row) return "failed";
  if (!canClaimDeskWork(kind, row.status as string | null)) return "changed";

  // Admin facilitation: route or reassign to any staff member.
  if (requested) {
    if (!desk.admin) return "failed";
    if (!(await isAssignableStaff(db, requested))) return "failed";
    if (row.assigned_to === requested) return "assigned";
    const { data, error } = await db.from(target.table)
      .update({ assigned_to: requested }).eq("id", id).select("id").maybeSingle();
    if (error || !data) return "failed";
    await writeAudit({
      actorUserId: desk.me.id,
      actorRole: desk.me.role,
      action: `${kind}.assign`,
      entityType: kind,
      entityId: id,
      metadata: {
        assignedTo: requested,
        from: row.assigned_to ?? null,
        route: true,
      },
    });
    refreshDesk([target.path]);
    return "assigned";
  }

  // Staff self-claim: only an open, unassigned row.
  if (row.assigned_to) return "changed";
  const assignedTo = desk.me.id;
  const { data, error } = await db.from(target.table)
    .update({ assigned_to: assignedTo }).eq("id", id).is("assigned_to", null).select("id").maybeSingle();
  if (error) return "failed";
  if (!data) return "changed";
  await writeAudit({
    actorUserId: desk.me.id,
    actorRole: desk.me.role,
    action: `${kind}.assign`,
    entityType: kind,
    entityId: id,
    metadata: { assignedTo, claim: true },
  });
  refreshDesk([target.path]);
  return "claimed";
}
