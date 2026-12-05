"use server";

import { requireDesk } from "@/lib/desk/access";
import { writeAudit } from "@/lib/desk/audit";
import { refreshDesk } from "@/lib/desk/refresh";
import { createServiceClient } from "@/lib/supabase/server";

const TABLES = {
  ticket: { table: "tickets", path: "/desk/tickets" },
  safety: { table: "safety_reports", path: "/desk/safety" },
  verification: { table: "profile_verification_cases", path: "/desk/verification" },
  profile: { table: "profiles", path: "/desk/profiles" },
} as const;

type ClaimResult = "claimed" | "changed" | "failed";

export async function assignDeskWork(formData: FormData): Promise<ClaimResult> {
  const desk = await requireDesk();
  if (!desk.allowed) return "failed";
  const kind = String(formData.get("kind") ?? "") as keyof typeof TABLES;
  const id = String(formData.get("id") ?? "");
  if (!id || !Object.hasOwn(TABLES, kind)) return "failed";
  const target = TABLES[kind];
  const db = createServiceClient() ?? desk.supabase;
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
