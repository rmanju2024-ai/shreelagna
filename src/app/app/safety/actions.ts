"use server";

import { loadMemberGate, requireMemberGate } from "@/lib/auth/member-gate";
import { matchingToolsLocked, workingProfileStatus } from "@/lib/profile/visibility";
import { requireWorkingProfile } from "@/lib/profile/working-profile";
import { writeAudit } from "@/lib/desk/audit";
import { createServiceClient } from "@/lib/supabase/server";
import { revalidateBrowsePeer } from "@/lib/match/revalidate-browse-peer";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isLegacyMemberBlocks } from "./member-blocks";

const CATEGORIES = new Set(["fake_profile", "harassment", "money_request", "inappropriate_content", "marital_status", "other"]);

async function member() {
  const { supabase, me } = await requireMemberGate("/app/safety");
  const working = await requireWorkingProfile(supabase, me);
  if (matchingToolsLocked(workingProfileStatus(working))) redirect("/app/account");
  return { db: createServiceClient() ?? supabase, me, id: working.id };
}

/** Soft gate for client Block control — never bounce the browser to /login. */
async function memberSoft() {
  const gate = await loadMemberGate();
  if (!gate.ok) return { ok: false as const, error: "Sign in again, then try blocking." };
  const working = await requireWorkingProfile(gate.supabase, gate.me);
  if (matchingToolsLocked(workingProfileStatus(working))) {
    return { ok: false as const, error: "Finish or reopen your profile before using safety tools." };
  }
  return {
    ok: true as const,
    db: createServiceClient() ?? gate.supabase,
    me: gate.me,
    id: working.id,
  };
}

export async function blockProfile(formData: FormData) {
  const gate = await memberSoft();
  if (!gate.ok) return { ok: false as const, error: gate.error };
  const { db, me, id } = gate;
  const targetId = String(formData.get("profile_id") ?? "");
  if (!targetId || targetId === id) return { ok: false as const, error: "This profile cannot be blocked." };
  const { error } = await db.from("member_blocks").upsert(
    { blocker_profile_id: id, blocked_profile_id: targetId },
    { onConflict: "blocker_profile_id,blocked_profile_id", ignoreDuplicates: true },
  );
  if (error) return { ok: false as const, error: "Could not block this profile just now. Please try again." };
  await writeAudit({
    actorUserId: me.id,
    actorRole: me.role,
    action: "safety.block",
    entityType: "profile",
    entityId: targetId,
    metadata: { from: id, to: targetId },
  });
  revalidateBrowsePeer(targetId);
  revalidatePath("/app/interests");
  revalidatePath("/app/chat");
  revalidatePath("/app/blocked");
  revalidatePath("/app/shortlist");
  return { ok: true as const };
}

export async function reportProfile(targetId: string, formData: FormData) {
  const { db, me, id } = await member();
  const category = String(formData.get("category") ?? "");
  const details = String(formData.get("details") ?? "").trim().slice(0, 2000);
  const failure = targetId ? `/browse/${encodeURIComponent(targetId)}/report?safety=report_error` : "/app/safety?safety=report_error";
  if (!targetId || targetId === id || !CATEGORIES.has(category)) {
    redirect(failure);
  }
  const { error } = await db.from("safety_reports").insert({
    reporter_profile_id: id,
    reported_profile_id: targetId,
    category,
    details: details || null,
  });
  if (error && error.code !== "23505") {
    redirect(failure);
  }
  await writeAudit({
    actorUserId: me.id,
    actorRole: me.role,
    action: "safety.report",
    entityType: "profile",
    entityId: targetId,
    metadata: { from: id, to: targetId, category },
  });
  revalidatePath("/app/safety");
  redirect("/app/safety?safety=reported");
}

export async function unblockProfile(ownerId: string, targetId: string) {
  const { supabase, me } = await requireMemberGate("/app/blocked");
  const working = await requireWorkingProfile(supabase, me);
  if (matchingToolsLocked(workingProfileStatus(working))) redirect("/app/account");
  const id = working.id;
  if (id !== ownerId || !targetId) redirect("/app/blocked?safety=unblock_error");

  const remove = () => supabase
    .from("member_blocks")
    .delete()
    .eq("blocker_profile_id", id)
    .eq("blocked_profile_id", targetId);
  const filtered = await remove().eq("by_staff", false).select("blocked_profile_id");
  const removed = isLegacyMemberBlocks(filtered.error) ? await remove().select("blocked_profile_id") : filtered;
  if (removed.error) redirect("/app/blocked?safety=unblock_error");
  if (removed.data?.length) {
    await writeAudit({
      actorUserId: me.id,
      actorRole: me.role,
      action: "safety.unblock",
      entityType: "profile",
      entityId: targetId,
      metadata: { from: id, to: targetId },
    });
  }
  revalidatePath("/app/blocked");
  revalidateBrowsePeer(targetId);
  revalidatePath("/app/shortlist");
  revalidatePath("/app/interests");
  revalidatePath("/app/chat");
  redirect("/app/blocked?safety=unblocked");
}
