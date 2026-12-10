"use server";

import { ensureAppUser, getAuth } from "@/lib/auth/session";
import { writeAudit } from "@/lib/desk/audit";
import { matchingToolsLocked } from "@/lib/profile/visibility";
import { cleanClosedCaseEvidence } from "@/lib/verification/evidence";
import {
  isOpenVerification,
  OPEN_VERIFICATION_STATUSES,
  readMemberVerification,
  type REVIEW_NOTICES,
} from "@/lib/verification/member-cases";
import { createServiceClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

function feedback(code: keyof typeof REVIEW_NOTICES): never {
  redirect(`/app/verification?review=${code}#verification-feedback`);
}

async function memberSession() {
  const { supabase, user } = await getAuth();
  if (!supabase || !user) feedback("auth");
  const me = await ensureAppUser(supabase, user);
  if (!me) feedback("auth");
  return { supabase, me };
}

async function ownCase(caseId: string) {
  if (!caseId) feedback("stale");
  const { supabase, me } = await memberSession();
  const { data: item, error } = await supabase
    .from("profile_verification_cases")
    .select("id, profile_id, status, document_type")
    .eq("id", caseId)
    .eq("requested_by", me.id)
    .maybeSingle();
  if (error) feedback("failed");
  if (!item) feedback("stale");
  const db = createServiceClient();
  if (!db) feedback("failed");
  return { me, db, supabase, item };
}

function refreshVerification() {
  revalidatePath("/app/verification");
  revalidatePath("/desk/verification");
}

export async function requestVerification(formData: FormData) {
  const { supabase, me } = await memberSession();
  const posted = String(formData.get("profile_id") ?? "");
  const profileId = posted || me.active_profile_id || "";
  if (!profileId) feedback("stale");
  const { data: profile } = await supabase.from("profiles").select("status").eq("id", profileId).eq("created_by", me.id).maybeSingle();
  if (matchingToolsLocked(profile?.status)) redirect("/app/account");
  const state = await readMemberVerification(supabase, profileId, me.id);
  if (!state) feedback("failed");
  if (state.hasOpenCase) feedback("busy");
  if (!state.canRequest) feedback("stale");
  const { data: item, error } = await supabase
    .from("profile_verification_cases")
    .insert({ profile_id: profileId, requested_by: me.id, document_type: "identity" })
    .select("id")
    .single();
  if (error?.code === "23505") feedback("busy");
  if (error || !item) feedback("failed");
  await writeAudit({
    actorUserId: me.id,
    actorRole: me.role,
    action: "verification.request",
    entityType: "verification_case",
    entityId: item.id,
    metadata: { documentType: "identity" },
  });
  refreshVerification();
  feedback("requested");
}

export async function appealVerification(formData: FormData) {
  const caseId = String(formData.get("case_id") ?? "");
  const note = String(formData.get("note") ?? "").trim().slice(0, 300);
  const owned = await ownCase(caseId);
  if (owned.item.status !== "rejected" || owned.item.document_type !== "identity") feedback("stale");
  const state = await readMemberVerification(owned.supabase, owned.item.profile_id, owned.me.id);
  if (!state) feedback("failed");
  if (state.hasOpenCase) feedback("busy");
  if (!state.canAppeal || state.shown?.id !== owned.item.id) feedback("stale");
  const { data: item, error } = await owned.db
    .from("profile_verification_cases")
    .update({
      status: "appealed",
      appeal_note: note || null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", owned.item.id)
    .eq("requested_by", owned.me.id)
    .eq("status", "rejected")
    .select("id")
    .maybeSingle();
  if (error?.code === "23505") feedback("busy");
  if (error) feedback("failed");
  if (!item) feedback("stale");
  await writeAudit({
    actorUserId: owned.me.id,
    actorRole: owned.me.role,
    action: "verification.appeal",
    entityType: "verification_case",
    entityId: owned.item.id,
  });
  refreshVerification();
  feedback("appealed");
}

export async function withdrawVerification(formData: FormData) {
  const caseId = String(formData.get("case_id") ?? "");
  const owned = await ownCase(caseId);
  if (!isOpenVerification(owned.item.status)) feedback("stale");
  const now = new Date().toISOString();
  const { data: item, error } = await owned.db
    .from("profile_verification_cases")
    .update({ status: "withdrawn", updated_at: now, evidence_delete_after: now, evidence_cleaned_at: null, evidence_cleanup_retry_at: null })
    .eq("id", owned.item.id)
    .eq("requested_by", owned.me.id)
    .in("status", OPEN_VERIFICATION_STATUSES)
    .select("id, updated_at")
    .maybeSingle();
  if (error) feedback("failed");
  if (!item) feedback("stale");
  const cleaned = await cleanClosedCaseEvidence(owned.db, {
    case_id: item.id, profile_id: owned.item.profile_id, version: item.updated_at,
  }).catch(() => false);
  await writeAudit({
    actorUserId: owned.me.id,
    actorRole: owned.me.role,
    action: "verification.withdraw",
    entityType: "verification_case",
    entityId: owned.item.id,
  });
  refreshVerification();
  feedback(cleaned ? "withdrawn" : "cleanup");
}
