import { revalidatePath } from "next/cache";

/** Bust Discover list + peek/full profile so interest/chat/block state reloads immediately. */
export function revalidateBrowsePeer(...profileIds: Array<string | null | undefined>) {
  revalidatePath("/browse");
  revalidatePath("/browse", "layout");
  const seen = new Set<string>();
  for (const raw of profileIds) {
    const id = String(raw ?? "").trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    revalidatePath(`/browse/${id}`);
  }
}
