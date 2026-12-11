"use server";

import { requireDesk } from "@/lib/desk/access";
import { writeAudit } from "@/lib/desk/audit";
import {
  deskMarriageFixedPatch,
  deskProfileStatusLabel,
  deskStatusDeniedReason,
  isDeskProfileStatusOp,
} from "@/lib/desk/desk-status";
import { contactTextHash } from "@/lib/moderation/content-flags";
import { detectReviewLang, isMemberAbout, translateText } from "@/lib/moderation/indian-lang";
import { aboutPlainText } from "@/lib/profile/about-html";
import { missingPayloadColumn } from "@/lib/profile/db-errors";
import { hasDeleteConfirmation } from "@/lib/profile/delete-confirmation";
import { createServiceClient } from "@/lib/supabase/server";
import { refreshDesk } from "@/lib/desk/refresh";
import { recordStaffReviewNotice } from "@/lib/notify/house-notice";

function refresh() {
  refreshDesk(["/desk/profiles", "/desk/analytics"]);
}

async function auditDeskDenied(args: {
  actorUserId?: string | null;
  actorRole?: string | null;
  entityId: string;
  action: string;
  reason: string;
  metadata?: Record<string, unknown>;
}) {
  await writeAudit({
    actorUserId: args.actorUserId,
    actorRole: args.actorRole,
    action: args.action,
    entityType: "profile",
    entityId: args.entityId,
    metadata: { denied: true, reason: args.reason, ...(args.metadata ?? {}) },
  });
}

export async function setProfileStatus(_message: string | null, formData: FormData): Promise<string> {
  const desk = await requireDesk("/desk/profiles");
  if (!desk.allowed) return "Staff access is required.";
  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "");
  const version = String(formData.get("version") ?? "");
  if (!id || !version || !isDeskProfileStatusOp(status)) return "Select a valid status and try again.";
  const db = createServiceClient() ?? desk.supabase;
  const { data: profile, error: loadError } = await db.from("profiles")
    .select("id, created_by, subject_full_name, member_code, current_city, current_state, trust_review_note, updated_at, assigned_to, status")
    .eq("id", id).maybeSingle();
  if (loadError) return "Could not load the profile. Try again.";
  if (!profile) return "Could not load the profile. Try again.";

  const denied = deskStatusDeniedReason({
    assignedTo: profile.assigned_to,
    meId: desk.me?.id,
    versionMatch: profile.updated_at === version,
  });
  if (denied) {
    const message =
      denied === "stale"
        ? "The profile changed. Refresh the queue before saving."
        : denied === "unassigned"
          ? "Take this profile before changing status or adding a comment."
          : "Only the assigned staff member can change status or add a comment.";
    await auditDeskDenied({
      actorUserId: desk.me?.id,
      actorRole: desk.me?.role,
      entityId: id,
      action: "profile.status",
      reason: denied,
      metadata: { status, from: profile.status ?? undefined },
    });
    return message;
  }

  const comment = String(formData.get("review_comment") ?? "").trim().slice(0, 500);
  const previousStatus = String(profile.status ?? "");
  const { data: saved, error } = await desk.supabase.rpc("save_desk_profile_status", {
    p_profile_id: id, p_version: version, p_status: status, p_note: comment || null,
  });
  if (error) {
    await auditDeskDenied({
      actorUserId: desk.me?.id,
      actorRole: desk.me?.role,
      entityId: id,
      action: "profile.status",
      reason: "rpc_error",
      metadata: { status, from: previousStatus || undefined },
    });
    return "Could not save this decision. Try again.";
  }
  if (saved !== true) {
    await auditDeskDenied({
      actorUserId: desk.me?.id,
      actorRole: desk.me?.role,
      entityId: id,
      action: "profile.status",
      reason: "stale",
      metadata: { status, from: previousStatus || undefined },
    });
    return "The profile changed or is no longer available to review. Refresh the queue.";
  }

  let marriageColumnsFailed = false;
  if (status === "married") {
    const patch = deskMarriageFixedPatch(comment || null);
    const { error: marriageError } = await db.from("profiles").update(patch).eq("id", id);
    if (marriageError) {
      marriageColumnsFailed = true;
      console.error("Desk marriage columns failed", marriageError);
      await auditDeskDenied({
        actorUserId: desk.me?.id,
        actorRole: desk.me?.role,
        entityId: id,
        action: "profile.status",
        reason: "marriage_columns",
        metadata: { status, from: previousStatus || undefined },
      });
    }
  }

  if (comment && profile.created_by) {
    await recordStaffReviewNotice(db, {
      userId: String(profile.created_by),
      profileId: id,
      body: comment,
    });
  }

  const changeRows: { field: string; from: string; to: string }[] = [];
  if (previousStatus && previousStatus !== status) {
    changeRows.push({
      field: "Status",
      from: deskProfileStatusLabel(previousStatus),
      to: deskProfileStatusLabel(status),
    });
  }
  if (comment && comment !== String(profile.trust_review_note ?? "").trim()) {
    changeRows.push({
      field: "Review comment",
      from: String(profile.trust_review_note ?? "").trim() || "—",
      to: comment,
    });
  }
  if (changeRows.length) {
    await writeAudit({
      actorUserId: desk.me?.id,
      actorRole: desk.me?.role,
      action: "profile.change",
      entityType: "profile",
      entityId: id,
      metadata: { by: "staff", changes: changeRows },
    });
  }

  await writeAudit({
    actorUserId: desk.me?.id,
    actorRole: desk.me?.role,
    action: "profile.status",
    entityType: "profile",
    entityId: id,
    metadata: {
      status,
      from: previousStatus || undefined,
      note: comment || undefined,
      profile: profile.subject_full_name ?? undefined,
      memberCode: profile.member_code ?? undefined,
      place: [profile.current_city, profile.current_state].filter(Boolean).join(", ") || undefined,
      ...(status === "married" ? { marriageSource: "desk" } : {}),
      ...(marriageColumnsFailed ? { marriageColumnsFailed: true } : {}),
    },
  });
  refreshDesk(["/desk/profiles", "/desk/people", `/app/profiles/${id}`, `/browse/${id}`]);
  return marriageColumnsFailed
    ? "Marriage fixed was saved, but marriage details could not be recorded. Try again."
    : "Profile decision saved.";
}

export async function setProfileTrustTier(formData: FormData): Promise<string> {
  const desk = await requireDesk("/desk/profiles");
  if (!desk.allowed) return "Staff access is required.";
  const id = String(formData.get("id") ?? "");
  const trustTier = String(formData.get("trust_tier") ?? "");
  // Identity checks need a dedicated evidence-review workflow; desk staff can only
  // publish the states this screen can substantiate today.
  if (!id || !["submitted", "mobile_confirmed", "details_reviewed"].includes(trustTier)) {
    return "Select a valid trust state and try again.";
  }
  const db = createServiceClient() ?? desk.supabase;
  const { data: profile } = await db.from("profiles").select("id, created_by, assigned_to").eq("id", id).maybeSingle();
  if (!profile) return "Could not load the profile. Try again.";
  if (!profile.assigned_to) {
    await auditDeskDenied({
      actorUserId: desk.me?.id,
      actorRole: desk.me?.role,
      entityId: id,
      action: "profile.trust_tier",
      reason: "unassigned",
      metadata: { trustTier },
    });
    return "Take this profile before changing trust.";
  }
  if (profile.assigned_to !== desk.me?.id) {
    await auditDeskDenied({
      actorUserId: desk.me?.id,
      actorRole: desk.me?.role,
      entityId: id,
      action: "profile.trust_tier",
      reason: "held",
      metadata: { trustTier },
    });
    return "Only the assigned staff member can change trust.";
  }
  const { data: owner } = await db.from("app_users").select("role").eq("id", profile.created_by).maybeSingle();
  if (owner?.role === "admin" && !desk.admin) {
    await auditDeskDenied({
      actorUserId: desk.me?.id,
      actorRole: desk.me?.role,
      entityId: id,
      action: "profile.trust_tier",
      reason: "admin_owned",
      metadata: { trustTier },
    });
    return "Admin profiles stay with admin.";
  }
  const { error } = await db.from("profiles").update({ trust_tier: trustTier }).eq("id", id).eq("assigned_to", desk.me.id);
  if (error) {
    await auditDeskDenied({
      actorUserId: desk.me?.id,
      actorRole: desk.me?.role,
      entityId: id,
      action: "profile.trust_tier",
      reason: "save_error",
      metadata: { trustTier },
    });
    return "Could not save trust. Try again.";
  }
  await writeAudit({
    actorUserId: desk.me?.id,
    actorRole: desk.me?.role,
    action: "profile.trust_tier",
    entityType: "profile",
    entityId: id,
    metadata: { trustTier },
  });
  refresh();
  return "Trust updated.";
}

export async function deleteDeskProfile(
  _previousState: { ok: boolean; error?: string },
  formData: FormData,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const desk = await requireDesk("/desk/profiles");
  if (!desk.allowed) return { ok: false, error: "Not allowed." };
  if (!desk.admin) return { ok: false, error: "Only an admin can delete a profile from Desk." };
  const id = String(formData.get("profile_id") ?? "");
  if (!hasDeleteConfirmation(formData.get("confirmation"))) {
    return { ok: false, error: 'Type DELETE to confirm.' };
  }
  const db = createServiceClient() ?? desk.supabase;
  const { data: profile } = await db.from("profiles").select("id, created_by").eq("id", id).maybeSingle();
  if (!profile) return { ok: false, error: "Profile not found." };
  const { data: owner } = await db.from("app_users").select("role").eq("id", profile.created_by).maybeSingle();
  if (owner?.role === "admin" && !desk.admin) return { ok: false, error: "Not allowed." };
  const { data: media, error: mediaError } = await db.from("media").select("storage_path").eq("profile_id", id);
  if (mediaError) return { ok: false, error: "Profile could not be deleted just now." };
  const paths = (media ?? []).map((item) => item.storage_path).filter((path): path is string => Boolean(path));
  if (paths.length) {
    const { error: storageError } = await db.storage.from("profile-media").remove(paths);
    if (storageError) return { ok: false, error: "Profile media could not be removed. Please try again." };
  }
  const { error } = await db.from("profiles").delete().eq("id", id);
  if (error) return { ok: false, error: "Profile could not be deleted just now. Please try again." };
  await writeAudit({
    actorUserId: desk.me?.id,
    actorRole: desk.me?.role,
    action: "profile.delete.desk",
    entityType: "profile",
    entityId: id,
  });
  refresh();
  return { ok: true };
}

async function loadDeskProfile(id: string) {
  const desk = await requireDesk("/desk/profiles");
  if (!desk.allowed) return { error: "Not allowed." as const };
  const db = createServiceClient() ?? desk.supabase;
  const { data: profile } = await db
    .from("profiles")
    .select("id, created_by, about, siblings_note, assigned_to")
    .eq("id", id)
    .maybeSingle();
  if (!profile) return { error: "Profile not found." as const };
  const { data: owner } = await db.from("app_users").select("role").eq("id", profile.created_by).maybeSingle();
  if (owner?.role === "admin" && !desk.admin) return { error: "Not allowed." as const };
  return { desk, db, profile };
}

export async function clearContactFlags(profileId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const loaded = await loadDeskProfile(profileId);
  if ("error" in loaded) return { ok: false, error: String(loaded.error ?? "Not allowed.") };
  const { desk, db, profile } = loaded;
  if (!profile.assigned_to || profile.assigned_to !== desk.me?.id) {
    return { ok: false, error: "Take this profile before clearing flags." };
  }
  const hash = contactTextHash(typeof profile.about === "string" ? profile.about : "");
  const payload = { contact_flags_cleared_hash: hash };
  const { error } = await db.from("profiles").update(payload).eq("id", profileId).eq("assigned_to", desk.me.id);
  if (error) {
    if (missingPayloadColumn(error, payload)) {
      return { ok: false, error: "Run SQL 051 in Supabase, then try again." };
    }
    return { ok: false, error: "Could not clear this flag." };
  }
  await writeAudit({
    actorUserId: desk.me?.id,
    actorRole: desk.me?.role,
    action: "profile.flags.clear",
    entityType: "profile",
    entityId: profileId,
  });
  refreshDesk(["/desk/profiles", "/desk/people", "/desk/audit", `/app/profiles/${profileId}`, `/browse/${profileId}`]);
  return { ok: true };
}

export async function translateProfileCopy(
  profileId: string,
  field: "about" | "family",
  target: "en" | "kn" = "en",
): Promise<{ ok: true; lang: string; text: string } | { ok: false; error: string }> {
  const loaded = await loadDeskProfile(profileId);
  if ("error" in loaded) return { ok: false, error: String(loaded.error ?? "Not allowed.") };
  const copy = fieldCopy(loaded.profile, field);
  const text = await translateCopy(copy, target);
  if (!text) {
    return { ok: false, error: field === "family" ? "No family note to translate." : "No intro to translate." };
  }
  await writeAudit({
    actorUserId: loaded.desk.me?.id,
    actorRole: loaded.desk.me?.role,
    action: "profile.translate",
    entityType: "profile",
    entityId: profileId,
    metadata: { field, target },
  });
  return { ok: true, lang: target === "kn" ? "Kannada" : "English", text };
}

export async function translateProfileBundle(profileId: string): Promise<
  | {
      ok: true;
      introEn: string | null;
      introKn: string | null;
      familyEn: string | null;
      familyKn: string | null;
    }
  | { ok: false; error: string }
> {
  const loaded = await loadDeskProfile(profileId);
  if ("error" in loaded) return { ok: false, error: String(loaded.error ?? "Not allowed.") };
  const about = typeof loaded.profile.about === "string" ? loaded.profile.about : "";
  const family =
    typeof loaded.profile.siblings_note === "string" ? loaded.profile.siblings_note : "";
  const [introEn, introKn, familyEn, familyKn] = await Promise.all([
    translateCopy(about, "en"),
    translateCopy(about, "kn"),
    translateCopy(family, "en"),
    translateCopy(family, "kn"),
  ]);
  await writeAudit({
    actorUserId: loaded.desk.me?.id,
    actorRole: loaded.desk.me?.role,
    action: "profile.translate",
    entityType: "profile",
    entityId: profileId,
    metadata: { field: "bundle", target: "en,kn" },
  });
  return { ok: true, introEn, introKn, familyEn, familyKn };
}

function fieldCopy(profile: { about?: unknown; siblings_note?: unknown }, field: "about" | "family") {
  return field === "family"
    ? typeof profile.siblings_note === "string"
      ? profile.siblings_note
      : ""
    : typeof profile.about === "string"
      ? profile.about
      : "";
}

async function translateCopy(copy: string, target: "en" | "kn"): Promise<string | null> {
  if (!isMemberAbout(copy)) return null;
  const raw = aboutPlainText(copy);
  const lang = detectReviewLang(raw);
  if (lang.code === target) return raw;
  try {
    const text = await translateText(raw, lang.code, target);
    return text.trim() || null;
  } catch {
    return null;
  }
}
