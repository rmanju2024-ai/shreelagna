import type { SupabaseClient } from "@supabase/supabase-js";
import { collectInterestBatches, collectInterestRows, loadInterestBlocks } from "@/app/app/interests/interest-data";
import { hiddenFromViewer } from "@/lib/match/hide-from";
import { effectiveInterestStatus } from "@/lib/match/interest-status";
import { inboxPhotoVisible } from "@/lib/match/photo-privacy";
import { canViewProfile, isListedProfileStatus } from "@/lib/profile/visibility";

type Viewer = {
  profile_type: string | null;
  status: string | null;
  current_city: string | null;
  community_id: string | null;
  communities: { name: string | null } | { name: string | null }[] | null;
};

function profileType(value: string | null) {
  return value === "vara" || value === "vadhu" ? value : null;
}

export async function loadShortlist(supabase: SupabaseClient, db: SupabaseClient, ownerId: string) {
  const saved = await collectInterestRows((from, to) => supabase.from("profile_shortlists")
    .select("shortlisted_profile_id").eq("owner_profile_id", ownerId)
    .order("created_at", { ascending: false }).order("shortlisted_profile_id").range(from, to));
  const ids = saved.data.map((row) => row.shortlisted_profile_id as string);
  const empty = { ids, profiles: new Map<string, never>(), photos: new Map<string, string>() };
  if (saved.error || !ids.length) return { ...empty, failed: Boolean(saved.error) };

  const [viewerResult, blocks, targets, interests] = await Promise.all([
    supabase.from("profiles").select("profile_type, status, current_city, community_id, communities(name)")
      .eq("id", ownerId).maybeSingle<Viewer>(),
    loadInterestBlocks(db, ownerId),
    collectInterestBatches(ids, (batch) => db.from("profiles").select(
      "id, subject_full_name, profile_type, status, date_of_birth, current_city, current_state, current_country, hide_from_cities, hide_from_communities, hide_photo_until_accept, owner:app_users!profiles_created_by_fkey(role)",
    ).in("id", batch)),
    collectInterestRows((from, to) => supabase.from("interests")
      .select("from_profile_id, to_profile_id, status, created_at").or(`from_profile_id.eq.${ownerId},to_profile_id.eq.${ownerId}`)
      .in("status", ["pending", "accepted"]).order("id").range(from, to)),
  ]);
  const viewer = viewerResult.data;
  if (!viewer || viewerResult.error || blocks.error || targets.error) return { ...empty, failed: true };

  const community = Array.isArray(viewer.communities) ? viewer.communities[0]?.name : viewer.communities?.name;
  const accepted = new Set<string>();
  const linked = new Set<string>();
  for (const row of interests.error ? [] : interests.data) {
    if (row.from_profile_id !== ownerId && row.to_profile_id !== ownerId) continue;
    const other = row.from_profile_id === ownerId ? row.to_profile_id : row.from_profile_id;
    const status = effectiveInterestStatus(row.status, row.created_at);
    if (status === "accepted") accepted.add(other);
    if (status === "pending" || status === "accepted") linked.add(other);
  }
  const profiles = new Map(targets.data.flatMap((row) => {
    const targetType = profileType(row.profile_type);
    const owner = row.owner as { role?: string } | { role?: string }[] | null;
    const role = Array.isArray(owner) ? owner[0]?.role : owner?.role;
    if (!role || !targetType || !isListedProfileStatus(row.status) || blocks.blocked.has(row.id) || !canViewProfile({
      viewerType: profileType(viewer.profile_type),
      viewerStatus: viewer.status,
      targetType,
      targetStatus: row.status,
      isOwner: false,
      isStaff: false,
      targetOwnerIsAdmin: role === "admin",
      linkedByInterest: linked.has(row.id),
    })) return [];
    if (!Array.isArray(row.hide_from_cities) || !Array.isArray(row.hide_from_communities) ||
      (viewer.community_id && !community) ||
      (!linked.has(row.id) && hiddenFromViewer(row, { community, city: viewer.current_city }))) return [];
    return [[row.id, row] as const];
  }));
  const photoIds = [...profiles.values()].filter((row) => inboxPhotoVisible({
    status: row.status,
    hideUntilAccept: row.hide_photo_until_accept,
    accepted: accepted.has(row.id),
  })).map((row) => row.id);
  const photoRows = await collectInterestBatches(photoIds, (batch) =>
    collectInterestRows((from, to) => db.from("media").select("profile_id, storage_path, is_primary")
      .in("profile_id", batch).eq("kind", "photo").eq("status", "approved")
      .order("is_primary", { ascending: false }).order("created_at").order("id").range(from, to)),
  );
  const photos = new Map<string, string>();
  for (const row of photoRows.data) {
    if (row.storage_path && !photos.has(row.profile_id)) photos.set(row.profile_id, row.storage_path);
  }
  return { ids, profiles, photos, failed: Boolean(interests.error || photoRows.error) };
}
