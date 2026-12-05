"use server";

import { requireDesk } from "@/lib/desk/access";
import { writeAudit } from "@/lib/desk/audit";
import { createServiceClient } from "@/lib/supabase/server";
import { refreshDesk } from "@/lib/desk/refresh";

function refresh() {
  refreshDesk(["/desk/staff", "/desk/analytics"]);
}

export type StaffRoleResult = { message: string };

export async function appointStaff(_state: StaffRoleResult | null, formData: FormData): Promise<StaffRoleResult> {
  const desk = await requireDesk("/desk/staff");
  if (!desk.allowed || !desk.admin) return { message: "Only an admin can appoint staff." };
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!email) return { message: "Enter the member’s Google account email." };
  const db = createServiceClient() ?? desk.supabase;
  const { data: row, error } = await db.from("app_users").update({ role: "service" }).eq("email", email)
    .eq("role", "member").select("id, email").maybeSingle();
  if (error) return { message: "Could not appoint staff. Try again." };
  if (!row) return { message: "No eligible member found. Check the email or whether they’re already on the roster." };
  await writeAudit({
    actorUserId: desk.me?.id,
    actorRole: desk.me?.role,
    action: "staff.appoint",
    entityType: "user",
    entityId: row.id,
    metadata: { email: row.email },
  });
  refresh();
  return { message: "Staff access granted." };
}

export async function removeStaff(_state: StaffRoleResult | null, formData: FormData): Promise<StaffRoleResult> {
  const desk = await requireDesk("/desk/staff");
  if (!desk.allowed || !desk.admin) return { message: "Only an admin can remove staff." };
  const id = String(formData.get("id") ?? "");
  if (!id || id === desk.me.id) return { message: "This account cannot be removed from the roster." };
  const db = createServiceClient() ?? desk.supabase;
  const { data: row, error } = await db.from("app_users").update({ role: "member" }).eq("id", id)
    .eq("role", "service").select("id, email").maybeSingle();
  if (error) return { message: "Could not remove staff access. Try again." };
  if (!row) return { message: "This account no longer has staff access." };
  await writeAudit({
    actorUserId: desk.me?.id,
    actorRole: desk.me?.role,
    action: "staff.remove",
    entityType: "user",
    entityId: row.id,
    metadata: { email: row.email },
  });
  refresh();
  return { message: "Staff access removed." };
}
