import { ensureAppUser, getAuth } from "@/lib/auth/session";
import { DISCOVER_MINE_SELECT } from "@/lib/match/browse-query";
import { discoverTabCounts } from "@/lib/match/discover-tab-counts";
import { listOwnProfiles } from "@/lib/profile/own-profile";
import { canBrowseDiscover } from "@/lib/profile/visibility";
import { workingProfileId } from "@/lib/profile/working-profile";

const empty = () => new Response(null, { status: 204 });

/** Tab sizes for Discover, loaded after the page paints so the first view stays fast. */
export async function GET() {
  try {
    const { supabase, user } = await getAuth();
    if (!supabase || !user) return empty();
    const me = await ensureAppUser(supabase, user);
    if (!me) return empty();
    const listed = await listOwnProfiles(supabase, me.id, { throwOnError: true });
    const mineId = workingProfileId(me.active_profile_id, listed.map((row) => row.id));
    const status = listed.find((row) => row.id === mineId)?.status;
    if (!mineId || !canBrowseDiscover(status)) return empty();

    const { data: mine } = await supabase.from("profiles").select(DISCOVER_MINE_SELECT).eq("id", mineId).maybeSingle();
    if (!mine) return empty();
    const result = await discoverTabCounts(
      (fn, args) => supabase.rpc(fn, args),
      mineId,
      mine as unknown as Record<string, unknown>,
    );
    return result ? Response.json(result, { headers: { "Cache-Control": "private, no-store" } }) : empty();
  } catch {
    return empty();
  }
}
