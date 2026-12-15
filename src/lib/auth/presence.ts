import { createClient, createServiceClient } from "@/lib/supabase/server";
import { workingProfileId } from "@/lib/profile/working-profile";
import { istDayKey } from "@/lib/time/ist";

export async function writeLastSeen(userId: string) {
  const now = new Date().toISOString();
  const db = createServiceClient() ?? (await createClient());
  try {
    const [{ data: me }, { data: owned }] = await Promise.all([
      db.from("app_users").select("active_profile_id").eq("id", userId).maybeSingle(),
      db.from("profiles").select("id").eq("created_by", userId),
    ]);
    const workingId = workingProfileId(
      me?.active_profile_id,
      (owned ?? []).map((row) => String(row.id)),
    );
    await Promise.all([
      db.from("app_users").update({ last_seen_at: now }).eq("id", userId),
      workingId
        ? db.from("profiles").update({ last_seen_at: now }).eq("id", workingId).eq("created_by", userId)
        : Promise.resolve(),
      db.from("presence_days").upsert(
        { user_id: userId, day: istDayKey(new Date()) },
        { onConflict: "user_id,day", ignoreDuplicates: true },
      ),
    ]);
  } catch {
    /* last seen is best-effort */
  }
}
