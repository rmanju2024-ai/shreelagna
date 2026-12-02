"use server";

import { requireDesk } from "@/lib/desk/access";
import { writeAudit } from "@/lib/desk/audit";
import { missingPayloadColumn } from "@/lib/profile/db-errors";
import { refreshDesk } from "@/lib/desk/refresh";
import { createServiceClient } from "@/lib/supabase/server";

const TABLES = {
  ticket: { table: "tickets", path: "/desk/tickets" },
  safety: { table: "safety_reports", path: "/desk/safety" },
  verification: { table: "profile_verification_cases", path: "/desk/verification" },
  profile: { table: "profiles", path: "/desk/profiles" },
} as const;

export async function assignDeskWork(formData: FormData): Promise<boolean> {
  const desk = await requireDesk();
  if (!desk.allowed) return false;
  const kind = String(formData.get("kind") ?? "") as keyof typeof TABLES;
  const id = String(formData.get("id") ?? "");
  const assigned = String(formData.get("assigned_to") ?? "").trim();
  const claim = String(formData.get("claim") ?? "") === "1";
  if (!id || !(kind in TABLES)) return false;
  const target = TABLES[kind];
  const db = createServiceClient() ?? desk.supabase;
  const assignedTo = claim ? desk.me?.id ?? null : assigned || null;
  if (!assignedTo) return false;
  const payload: Record<string, unknown> = {
    assigned_to: assignedTo,
  };
  let { error } = await db.from(target.table).update(payload).eq("id", id);
  while (error) {
    const missing = missingPayloadColumn(error, payload);
    if (!missing) break;
    delete payload[missing];
    ({ error } = await db.from(target.table).update(payload).eq("id", id));
  }
  if (error || !("assigned_to" in payload)) return false;
  await writeAudit({
    actorUserId: desk.me?.id,
    actorRole: desk.me?.role,
    action: `${kind}.assign`,
    entityType: kind,
    entityId: id,
    metadata: { assignedTo, claim },
  });
  refreshDesk([target.path, "/about"]);
  return true;
}
