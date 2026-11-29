import type { SupabaseClient } from "@supabase/supabase-js";
import { isStaffRole } from "@/lib/desk/access";

/** A desk login is not a member listing. Any profile already on it stays a draft. */
export async function parkHouseProfiles(
  supabase: SupabaseClient,
  userId: string,
  role: string | null | undefined,
) {
  if (!isStaffRole(role)) return;
  await supabase
    .from("profiles")
    .update({ status: "draft" })
    .eq("created_by", userId)
    .in("status", ["active", "pending_review"]);
  await supabase.from("app_users").update({ active_profile_id: null }).eq("id", userId);
}
