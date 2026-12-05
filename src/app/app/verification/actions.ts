"use server";

import { ensureAppUser, getAuth } from "@/lib/auth/session";
import { writeAudit } from "@/lib/desk/audit";
import {
  EVIDENCE_BUCKET,
  EVIDENCE_MAX_FILES,
  evidenceExtension,
  evidenceFileProblem,
  deleteCaseEvidence,
  evidenceFolder,
  evidenceStore,
} from "@/lib/verification/evidence";
import { storageFailureCode } from "@/lib/verification/evidence-rules";
import { createServiceClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { redirect, unstable_rethrow } from "next/navigation";

const IN_PROGRESS = ["requested", "in_review", "appealed"] as const;

async function ownCase(caseId: string) {
  const { supabase, user } = await getAuth();
  if (!supabase || !user || !caseId) return null;
  const me = await ensureAppUser(supabase, user);
  if (!me) return null;
  const db = createServiceClient() ?? supabase;
  const { data: item } = await db
    .from("profile_verification_cases")
    .select("id, profile_id, status, document_type")
    .eq("id", caseId)
    .eq("requested_by", me.id)
    .maybeSingle();
  if (!item) return null;
  return { me, db, item };
}

export async function requestVerification(formData: FormData) {
  const type = String(formData.get("document_type") ?? "");
  if (type !== "identity") return;
  const { supabase, user } = await getAuth();
  if (!supabase || !user) return;
  const me = await ensureAppUser(supabase, user);
  if (!me) return;
  const posted = String(formData.get("profile_id") ?? "");
  const profileId = posted || me.active_profile_id || "";
  if (!profileId) return;
  const { data: own } = await supabase.from("profiles").select("id").eq("id", profileId).eq("created_by", me.id).maybeSingle();
  if (!own) return;
  const { data: open } = await supabase
    .from("profile_verification_cases")
    .select("id")
    .eq("profile_id", profileId)
    .eq("document_type", type)
    .in("status", [...IN_PROGRESS])
    .limit(1);
  if (open?.length) return;
  await supabase.from("profile_verification_cases").insert({ profile_id: profileId, requested_by: me.id, document_type: type });
  await writeAudit({
    actorUserId: me.id,
    actorRole: me.role,
    action: "verification.request",
    entityType: "verification_case",
    entityId: profileId,
    metadata: { documentType: type },
  });
  revalidatePath("/app/verification");
}

export async function appealVerification(formData: FormData) {
  const caseId = String(formData.get("case_id") ?? "");
  const note = String(formData.get("note") ?? "").trim().slice(0, 300);
  const owned = await ownCase(caseId);
  if (!owned || owned.item.status !== "rejected") return;
  const { data: busy } = await owned.db
    .from("profile_verification_cases")
    .select("id")
    .eq("profile_id", owned.item.profile_id)
    .in("status", [...IN_PROGRESS])
    .limit(1);
  if (busy?.length) return;
  await owned.db
    .from("profile_verification_cases")
    .update({
      status: "appealed",
      appeal_note: note || null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", owned.item.id)
    .eq("status", "rejected");
  await writeAudit({
    actorUserId: owned.me.id,
    actorRole: owned.me.role,
    action: "verification.appeal",
    entityType: "verification_case",
    entityId: owned.item.id,
  });
  revalidatePath("/app/verification");
  revalidatePath("/desk/verification");
}

export async function withdrawVerification(formData: FormData) {
  const caseId = String(formData.get("case_id") ?? "");
  const owned = await ownCase(caseId);
  if (!owned || !IN_PROGRESS.includes(owned.item.status as (typeof IN_PROGRESS)[number])) return;
  const { error } = await owned.db
    .from("profile_verification_cases")
    .update({ status: "withdrawn", updated_at: new Date().toISOString() })
    .eq("id", owned.item.id)
    .in("status", [...IN_PROGRESS]);
  if (error) return;
  const store = await evidenceStore();
  if (store) await deleteCaseEvidence(store, owned.item.profile_id, owned.item.id);
  await writeAudit({
    actorUserId: owned.me.id,
    actorRole: owned.me.role,
    action: "verification.withdraw",
    entityType: "verification_case",
    entityId: owned.item.id,
  });
  revalidatePath("/app/verification");
  revalidatePath("/desk/verification");
}

export async function uploadVerificationEvidence(formData: FormData, options?: { redirect?: boolean }) {
  const shouldRedirect = options?.redirect !== false;
  const back = (code: string) => {
    if (!shouldRedirect) return code;
    redirect(`/app/verification?upload=${code}`);
  };
  try {
    const caseId = String(formData.get("case_id") ?? "");
    const file = formData.get("file");
    if (!caseId || !file || typeof file !== "object" || !("arrayBuffer" in file) || !file.size) return back("missing");
    const problem = evidenceFileProblem(file);
    if (problem) return back(problem);
    const extension = evidenceExtension(file);
    if (!extension) return back("type");
    const { supabase, user } = await getAuth();
    if (!supabase || !user) return back("auth");
    const me = await ensureAppUser(supabase, user);
    if (!me) return back("auth");
    const { data: item } = await supabase
      .from("profile_verification_cases")
      .select("id, profile_id, status")
      .eq("id", caseId)
      .eq("requested_by", me.id)
      .maybeSingle();
    if (!item || !["requested", "in_review", "appealed"].includes(item.status)) return back("closed");
    const store = await evidenceStore();
    if (!store) return back("unavailable");
    const folder = evidenceFolder(item.profile_id, item.id);
    const existing = await store.storage.from(EVIDENCE_BUCKET).list(folder);
    if (existing.error) return back(storageFailureCode(existing.error.message));
    const already = (existing.data ?? []).filter((row) => row.name && row.name !== ".emptyFolderPlaceholder").length;
    if (already >= EVIDENCE_MAX_FILES) return back("limit");
    const path = `${folder}/${Date.now()}.${extension}`;
    const body = Buffer.from(await file.arrayBuffer());
    const contentType =
      extension === "pdf"
        ? "application/pdf"
        : extension === "png"
          ? "image/png"
          : extension === "heic"
            ? "image/heic"
            : extension === "heif"
              ? "image/heif"
              : "image/jpeg";
    const { error } = await store.storage.from(EVIDENCE_BUCKET).upload(path, body, {
      contentType,
      upsert: false,
    });
    if (error) return back(storageFailureCode(error.message));
    await store.from("profile_verification_cases").update({ status: "in_review", updated_at: new Date().toISOString() }).eq("id", item.id).eq("status", "requested");
    await writeAudit({
      actorUserId: me.id,
      actorRole: me.role,
      action: "verification.evidence.upload",
      entityType: "verification_case",
      entityId: item.id,
      metadata: { status: "in_review" },
    });
    revalidatePath("/app/verification");
    return back("ok");
  } catch (error) {
    unstable_rethrow(error);
    return back("storage");
  }
}
