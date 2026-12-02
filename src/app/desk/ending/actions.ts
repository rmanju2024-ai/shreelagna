"use server";

import { requireDesk } from "@/lib/desk/access";
import { writeAudit } from "@/lib/desk/audit";
import { refreshDesk } from "@/lib/desk/refresh";
import { recordStaffReviewNotice } from "@/lib/notify/house-notice";
import { createServiceClient } from "@/lib/supabase/server";

const RENEW_ALERT = "Please renew your plan as soon as possible so you can stay in touch with interested profiles.";

async function deliverRenewAlert(
  db: NonNullable<ReturnType<typeof createServiceClient>> | Awaited<ReturnType<typeof requireDesk>>["supabase"],
  desk: Awaited<ReturnType<typeof requireDesk>>,
  profileId: string,
) {
  const id = profileId.trim();
  if (!id) return false;
  const { data: profile } = await db
    .from("profiles")
    .select("id, created_by, trust_review_note")
    .eq("id", id)
    .maybeSingle();
  if (!profile?.created_by) return false;
  const { data: owner } = await db.from("app_users").select("role").eq("id", profile.created_by).maybeSingle();
  if (owner?.role === "admin" && !desk.admin) return false;
  const { error } = await db.from("profiles").update({ trust_review_note: RENEW_ALERT }).eq("id", id);
  if (error) return false;
  await recordStaffReviewNotice(db, { userId: String(profile.created_by), profileId: id, body: RENEW_ALERT });
  if (String(profile.trust_review_note ?? "").trim() !== RENEW_ALERT) {
    await writeAudit({
      actorUserId: desk.me?.id,
      actorRole: desk.me?.role,
      action: "profile.change",
      entityType: "profile",
      entityId: id,
      metadata: {
        by: "staff",
        changes: [{ field: "Review comment", from: String(profile.trust_review_note ?? "").trim() || "—", to: RENEW_ALERT }],
      },
    });
  }
  return true;
}

export async function sendRenewAlert(profileId: string) {
  const desk = await requireDesk("/desk/ending");
  if (!desk.allowed) return false;
  const db = createServiceClient() ?? desk.supabase;
  const ok = await deliverRenewAlert(db, desk, profileId);
  if (ok) refreshDesk(["/desk/ending", "/"]);
  return ok;
}

export async function sendRenewAlerts(profileIds: string[]) {
  const desk = await requireDesk("/desk/ending");
  if (!desk.allowed) return 0;
  const ids = [...new Set(profileIds.map((id) => id.trim()).filter(Boolean))].slice(0, 500);
  if (!ids.length) return 0;
  const db = createServiceClient() ?? desk.supabase;
  let sent = 0;
  for (const id of ids) {
    if (await deliverRenewAlert(db, desk, id)) sent += 1;
  }
  if (sent) refreshDesk(["/desk/ending", "/"]);
  return sent;
}
