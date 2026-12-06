"use server";

import { after } from "next/server";
import { requireDesk } from "@/lib/desk/access";
import { writeAudit } from "@/lib/desk/audit";
import { createServiceClient } from "@/lib/supabase/server";
import { refreshDesk } from "@/lib/desk/refresh";
import { isDeskVerifyDecision } from "@/lib/verification/desk-status";
import { cleanClosedCaseEvidence, evidenceFolder, readEvidenceNames } from "@/lib/verification/evidence";
import { isOpenVerification } from "@/lib/verification/member-cases";

export async function readVerificationFiles(id: string) {
  const desk = await requireDesk("/desk/verification");
  if (!desk.allowed) return null;
  const store = createServiceClient();
  if (!store) return null;
  const { data: item, error } = await store.from("profile_verification_cases")
    .select("id, profile_id, status, assigned_to").eq("id", id).maybeSingle();
  if (error || !item) return null;
  if (!isOpenVerification(item.status)) return [];
  if (!desk.admin && item.assigned_to !== desk.me.id) return null;
  const { names } = await readEvidenceNames(store, evidenceFolder(item.profile_id, item.id));
  return names?.map((name) => ({ url: `/desk/verification/file/${item.id}/${encodeURIComponent(name)}` })) ?? null;
}

export async function reviewVerificationCase(
  formData: FormData,
): Promise<"saved" | "stale" | "busy" | "note" | "unassigned" | "held" | "failed"> {
  const desk = await requireDesk("/desk/verification");
  if (!desk.allowed) return "failed";
  const id = String(formData.get("id") ?? "");
  const version = String(formData.get("version") ?? "");
  const status = String(formData.get("status") ?? "");
  const note = String(formData.get("note") ?? "").trim().slice(0, 500);
  // Staff decisions only: in_review / approved / rejected / expired.
  // Requested, appealed, and withdrawn stay member-owned.
  if (!id || !version || !isDeskVerifyDecision(status)) return "failed";
  if (status === "rejected" && !note) return "note";
  const db = createServiceClient();
  if (!db) return "failed";
  const { data: owned, error: ownedError } = await db.from("profile_verification_cases")
    .select("assigned_to").eq("id", id).maybeSingle();
  if (ownedError || !owned) return "failed";
  if (!owned.assigned_to) return "unassigned";
  if (owned.assigned_to !== desk.me.id) return "held";
  const { data, error } = await db.rpc("save_desk_verification_decision", {
    p_case_id: id, p_version: version, p_status: status, p_note: note || null, p_staff_id: desk.me.id,
  });
  if (error) return error.code === "23505" ? "busy" : "failed";
  const item = (data as { profile_id: string; document_type: string; version: string }[] | null)?.[0];
  if (!item) return "stale";

  if (!isOpenVerification(status)) {
    after(async () => {
      await cleanClosedCaseEvidence(db, { case_id: id, profile_id: item.profile_id, version: item.version });
    });
  }
  const { data: profile } = await db.from("profiles").select("subject_full_name, member_code, current_city, current_state")
    .eq("id", item.profile_id).maybeSingle();
  await writeAudit({
    actorUserId: desk.me.id,
    actorRole: desk.me.role,
    action: "verification.case.review",
    entityType: "verification_case",
    entityId: id,
    metadata: {
      status,
      documentType: item.document_type,
      profile: profile?.subject_full_name ?? undefined,
      memberCode: profile?.member_code ?? undefined,
      place: [profile?.current_city, profile?.current_state].filter(Boolean).join(", ") || undefined,
    },
  });
  refreshDesk(["/desk/verification", "/desk/profiles", "/app/verification", "/desk/audit"]);
  return "saved";
}
