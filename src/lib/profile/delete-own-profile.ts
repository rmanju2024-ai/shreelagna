import { loadMemberGate } from "@/lib/auth/member-gate";
import { writeAudit } from "@/lib/desk/audit";
import { hasDeleteConfirmation } from "@/lib/profile/delete-confirmation";
import { revalidatePath } from "next/cache";

export type OwnProfileDeleteResult =
  | { ok: true; switchedTo?: string }
  | { ok: false; error: string };

export async function performOwnProfileDelete(formData: FormData): Promise<OwnProfileDeleteResult> {
  const gate = await loadMemberGate();
  if (!gate.ok) return { ok: false, error: "Please sign in again." };
  const { supabase, me, usingService } = gate;
  if (me.role === "admin") return { ok: false, error: "This profile cannot be deleted here." };
  const profileId = String(formData.get("profile_id") ?? "");
  if (!hasDeleteConfirmation(formData.get("confirmation"))) {
    return { ok: false, error: "Type DELETE to confirm." };
  }
  if (!usingService) return { ok: false, error: "This profile could not be deleted just now. Please try again." };
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, created_by")
    .eq("id", profileId)
    .maybeSingle();
  if (!profile || profile.created_by !== me.id) {
    return { ok: false, error: "This profile is no longer available." };
  }
  const { data: media, error: mediaError } = await supabase
    .from("media")
    .select("storage_path")
    .eq("profile_id", profileId);
  if (mediaError) return { ok: false, error: "This profile could not be deleted just now." };
  const paths = (media ?? []).map((item) => item.storage_path).filter((path): path is string => Boolean(path));
  if (paths.length) {
    const { error: storageError } = await supabase.storage.from("profile-media").remove(paths);
    if (storageError) return { ok: false, error: "Profile media could not be removed. Please try again." };
  }
  const { data: deleted, error } = await supabase
    .from("profiles")
    .delete()
    .eq("id", profileId)
    .eq("created_by", me.id)
    .select("id")
    .maybeSingle();
  if (error || !deleted) return { ok: false, error: "This profile could not be deleted just now. Please try again." };
  const { data: rest } = await supabase
    .from("profiles")
    .select("id, subject_full_name, member_code")
    .eq("created_by", me.id);
  const remaining = (rest ?? []).filter((row) => row.id !== profileId);
  const nextActive =
    me.active_profile_id && remaining.some((row) => row.id === me.active_profile_id)
      ? me.active_profile_id
      : (remaining[0]?.id ?? null);
  if (nextActive !== me.active_profile_id) {
    await supabase.from("app_users").update({ active_profile_id: nextActive }).eq("id", me.id);
  }
  const nextRow = remaining.find((row) => row.id === nextActive);
  const switchedTo =
    typeof nextRow?.subject_full_name === "string" && nextRow.subject_full_name.trim()
      ? nextRow.subject_full_name.trim()
      : undefined;
  await writeAudit({
    actorUserId: me.id,
    actorRole: me.role,
    action: "profile.delete.self",
    entityType: "profile",
    entityId: profileId,
  });
  revalidatePath("/", "layout");
  revalidatePath("/");
  revalidatePath("/app");
  revalidatePath("/app/account");
  revalidatePath("/app/settings/closing");
  revalidatePath("/app/interests");
  revalidatePath("/app/chat");
  revalidatePath("/browse");
  return { ok: true, ...(switchedTo ? { switchedTo } : {}) };
}
