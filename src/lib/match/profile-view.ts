import { revalidatePath } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";

/** Keep Interests “You viewed” / “Who viewed you” fresh after a Discover open. */
export function revalidateInterestViews() {
  revalidatePath("/app/interests");
  revalidatePath("/app/interests/all");
}

/**
 * One row per viewer→viewed pair (unique). Re-opening the same profile only
 * bumps `viewed_at` so it rises to the top of You viewed — it does not add a duplicate card.
 */
export async function upsertProfileView(
  db: SupabaseClient,
  viewerProfileId: string,
  viewedProfileId: string,
  viewedAt = new Date().toISOString(),
) {
  if (!viewerProfileId || !viewedProfileId || viewerProfileId === viewedProfileId) {
    return { ok: false as const, reason: "invalid" as const };
  }
  const row = {
    viewer_profile_id: viewerProfileId,
    viewed_profile_id: viewedProfileId,
    viewed_at: viewedAt,
  };
  const saved = await db.from("profile_views").upsert(row, {
    onConflict: "viewer_profile_id,viewed_profile_id",
  });
  if (saved.error) {
    const inserted = await db.from("profile_views").insert(row);
    if (inserted.error) return { ok: false as const, reason: "write" as const };
  }
  return { ok: true as const };
}
