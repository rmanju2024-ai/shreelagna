import { DISCOVER_MINE_SELECT } from "@/lib/match/browse-query";
import { createServiceClient } from "@/lib/supabase/server";

type MineClient = {
  from: (table: string) => {
    select: (columns: string) => {
      eq: (column: string, value: string) => {
        maybeSingle: () => PromiseLike<{ data: unknown; error: unknown }>;
      };
    };
  };
};

/**
 * The working profile Discover ranks against. Prefers the slim select; if a column has drifted in
 * production (the select errors), reads the whole row so Discover and its counts still load.
 */
export async function loadDiscoverMine(
  supabase: unknown,
  mineId: string,
): Promise<Record<string, unknown> | null> {
  const owner = await (supabase as MineClient)
    .from("profiles")
    .select(DISCOVER_MINE_SELECT)
    .eq("id", mineId)
    .maybeSingle();
  if (!owner.error) return owner.data as Record<string, unknown> | null;
  const fallback = await ((createServiceClient() ?? supabase) as MineClient)
    .from("profiles")
    .select("*, religions(name), communities(name)")
    .eq("id", mineId)
    .maybeSingle();
  return fallback.error ? null : fallback.data as Record<string, unknown> | null;
}
