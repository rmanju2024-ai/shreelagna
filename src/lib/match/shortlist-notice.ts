import type { LooseDb } from "@/lib/db/loose-db";
import { profileShortlistedCopy } from "@/lib/match/alert-copy";

export async function upsertShortlistNotice(
  supabase: { from: (table: string) => unknown },
  input: { ownerUserId: string; ownerProfileId?: string; viewerProfileId: string; viewerName: string },
) {
  const client = supabase as LooseDb;
  const copy = profileShortlistedCopy(input.viewerName);
  const now = new Date().toISOString();
  const href = `/browse/${input.viewerProfileId}`;
  let lookup = client
    .from("notices")
    .select("id")
    .eq("user_id", input.ownerUserId)
    .eq("kind", copy.kind)
    .eq("match_profile_id", input.viewerProfileId);
  if (input.ownerProfileId) lookup = lookup.eq("for_profile_id", input.ownerProfileId);
  const { data: existing } = await lookup.order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (existing?.id) {
    await client
      .from("notices")
      .update({ created_at: now, read_at: null, title: copy.title, body: copy.body, href })
      .eq("id", existing.id);
    return;
  }
  await client.from("notices").insert({
    user_id: input.ownerUserId,
    kind: copy.kind,
    title: copy.title,
    body: copy.body,
    href,
    match_profile_id: input.viewerProfileId,
    for_profile_id: input.ownerProfileId ?? null,
  });
}
