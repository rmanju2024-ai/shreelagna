import type { SupabaseClient } from "@supabase/supabase-js";
import { isStaffRole } from "@/lib/desk/access";
import { createServiceClient } from "@/lib/supabase/server";

/** A desk login is not a member listing. Any profile already on it is hidden. */
export async function parkHouseProfiles(
  supabase: SupabaseClient,
  userId: string,
  role: string | null | undefined,
) {
  if (!isStaffRole(role)) return;
  const db = createServiceClient() ?? supabase;
  // Hide + mute view alerts so a parked listing never rings the desk phone.
  await db
    .from("profiles")
    .update({ status: "hidden", notify_profile_views: false })
    .eq("created_by", userId)
    .neq("status", "banned");
  await db.from("app_users").update({ active_profile_id: null }).eq("id", userId);
}
