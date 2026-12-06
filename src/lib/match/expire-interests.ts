import { isStalePending } from "@/lib/match/interest-status";
import { createClient, createServiceClient } from "@/lib/supabase/server";

/** House cleanup for stale pending interests. Requires a signed-in member session. */
export async function expireStaleInterestsForMember(profileId?: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  const db = createServiceClient();
  if (!db) return;

  if (profileId) {
    const { data: owned } = await db
      .from("profiles")
      .select("id")
      .eq("id", profileId)
      .eq("created_by", user.id)
      .maybeSingle();
    if (!owned) return;
  }

  const rpc = await db.rpc("expire_stale_interests");
  if (!rpc.error) return;
  if (!profileId) return;

  const { data } = await db
    .from("interests")
    .select("id, created_at, status")
    .eq("status", "pending")
    .or(`from_profile_id.eq.${profileId},to_profile_id.eq.${profileId}`);
  const stale = (data ?? []).filter((row) => isStalePending(row.created_at));
  if (!stale.length) return;
  await db
    .from("interests")
    .update({ status: "expired", responded_at: new Date().toISOString() })
    .eq("status", "pending")
    .in(
      "id",
      stale.map((row) => row.id),
    );
}
