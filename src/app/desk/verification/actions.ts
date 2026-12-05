"use server";

import { requireDesk } from "@/lib/desk/access";
import { writeAudit } from "@/lib/desk/audit";
import { createServiceClient } from "@/lib/supabase/server";
import { refreshDesk } from "@/lib/desk/refresh";
import { deleteCaseEvidence, evidenceDeleteAfter, evidenceStore, purgeExpiredEvidence } from "@/lib/verification/evidence";

const STATES = ["requested", "in_review", "appealed", "approved", "rejected", "expired", "withdrawn"] as const;

export async function reviewVerificationCase(formData: FormData) {
  const desk = await requireDesk("/desk/verification");
  if (!desk.allowed) return;
  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "");
  const note = String(formData.get("note") ?? "").trim().slice(0, 500);
  if (!id || !STATES.includes(status as (typeof STATES)[number])) return;
  if (status === "rejected" && !note) return;
  const db = createServiceClient() ?? desk.supabase;
  const reviewedAt = ["approved", "rejected", "expired"].includes(status) ? new Date().toISOString() : null;
  const closed = ["approved", "rejected", "expired"].includes(status);
  const payload = {
    status,
    reviewer_user_id: desk.me?.id,
    review_note: note || null,
    rejection_reason: status === "rejected" ? note : null,
    reviewed_at: reviewedAt,
    recheck_due_at: status === "approved" ? new Date(Date.now() + 730 * 24 * 60 * 60 * 1000).toISOString() : null,
    updated_at: new Date().toISOString(),
    ...(closed ? { evidence_delete_after: evidenceDeleteAfter() } : {}),
  };
  const { data: item, error } = await db.from("profile_verification_cases").update(payload).eq("id", id).select("profile_id, document_type").maybeSingle();
  if (error || !item) return;
  if (item.document_type === "identity") {
    if (status === "approved") {
      await db.from("profiles").update({ trust_tier: "identity_checked" }).eq("id", item.profile_id);
    } else if (status === "rejected" || status === "expired" || status === "withdrawn") {
      const { data: still } = await db
        .from("profile_verification_cases")
        .select("id")
        .eq("profile_id", item.profile_id)
        .eq("document_type", "identity")
        .eq("status", "approved")
        .neq("id", id)
        .limit(1);
      if (!still?.length) await db.from("profiles").update({ trust_tier: "details_reviewed" }).eq("id", item.profile_id).eq("trust_tier", "identity_checked");
    }
  }
  const { data: profile } = await db
    .from("profiles")
    .select("subject_full_name, member_code, current_city, current_state")
    .eq("id", item.profile_id)
    .maybeSingle();
  const place = [profile?.current_city, profile?.current_state].filter(Boolean).join(", ");
  await writeAudit({
    actorUserId: desk.me?.id,
    actorRole: desk.me?.role,
    action: "verification.case.review",
    entityType: "verification_case",
    entityId: id,
    metadata: {
      status,
      documentType: item.document_type,
      profile: profile?.subject_full_name ?? undefined,
      memberCode: profile?.member_code ?? undefined,
      place: place || undefined,
    },
  });
  refreshDesk(["/desk/verification", "/desk/profiles"]);
  const store = await evidenceStore();
  if (store && closed) await deleteCaseEvidence(store, item.profile_id, id);
  else if (store) await purgeExpiredEvidence(store);
}
