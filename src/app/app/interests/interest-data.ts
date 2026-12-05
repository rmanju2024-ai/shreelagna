import type { SupabaseClient } from "@supabase/supabase-js";
import type { PrimaryPhotoRow } from "@/lib/match/inbox-card";
import { inboxPhotoVisible } from "@/lib/match/photo-privacy";
import { isListedProfileStatus } from "@/lib/profile/visibility";

type QueryError = { code?: string; message?: string; details?: string; hint?: string };
type QueryResult<T> = { data: T[] | null; error: QueryError | null };

// Keep each request below the PostgREST row cap. Callers must provide a stable order.
export async function collectInterestRows<T>(
  read: (from: number, to: number) => PromiseLike<QueryResult<T>>,
  size = 200,
) {
  const rows: T[] = [];
  for (let from = 0; ; from += size) {
    const { data, error } = await read(from, from + size - 1);
    if (error) return { data: rows, error };
    rows.push(...(data ?? []));
    if ((data?.length ?? 0) < size) return { data: rows, error: null };
  }
}

// UUIDs go into a URL-encoded PostgREST filter, so keep each batch comfortably below URL limits.
export async function collectInterestBatches<T>(
  ids: string[],
  read: (batch: string[]) => PromiseLike<QueryResult<T>>,
  size = 50,
) {
  const rows: T[] = [];
  let firstError: QueryError | null = null;
  for (let from = 0; from < ids.length; from += size) {
    const { data, error } = await read(ids.slice(from, from + size));
    rows.push(...(data ?? []));
    firstError ??= error;
  }
  return { data: rows, error: firstError };
}

export async function loadInterestBlocks(db: SupabaseClient, profileId: string, peerId?: string) {
  const scope = peerId
    ? `and(blocker_profile_id.eq.${profileId},blocked_profile_id.eq.${peerId}),and(blocker_profile_id.eq.${peerId},blocked_profile_id.eq.${profileId})`
    : `blocker_profile_id.eq.${profileId},blocked_profile_id.eq.${profileId}`;
  const { data, error } = await collectInterestRows((from, to) => db.from("member_blocks")
    .select("blocker_profile_id, blocked_profile_id")
    .or(scope).order("blocker_profile_id").order("blocked_profile_id").range(from, to));
  const blocked = new Set(data.map((row) =>
    row.blocker_profile_id === profileId ? row.blocked_profile_id : row.blocker_profile_id,
  ));
  return { blocked, error };
}

export function archiveInterestScope(userId: string, profileId: string) {
  return `and(from_user_id.eq.${userId},from_profile_id.eq.${profileId}),and(to_user_id.eq.${userId},to_profile_id.eq.${profileId})`;
}

export function archiveCounterpart(
  row: {
    from_user_id: string | null;
    from_profile_id: string | null;
    from_name: string | null;
    to_user_id: string | null;
    to_profile_id: string | null;
    to_name: string | null;
  },
  userId: string,
  profileId: string,
) {
  if (row.from_profile_id === profileId && row.from_user_id === userId) {
    return { id: row.to_profile_id, name: row.to_name };
  }
  if (row.to_profile_id === profileId && row.to_user_id === userId) {
    return { id: row.from_profile_id, name: row.from_name };
  }
  return null;
}

export function newestInterestFirst(a: { at: string; id: string }, b: { at: string; id: string }) {
  return Date.parse(b.at) - Date.parse(a.at) || a.id.localeCompare(b.id);
}

export function interestPhotoVisibility(profile: {
  status?: string | null;
  hide_photo_until_accept?: boolean | null;
} | undefined, accepted: boolean) {
  if (!isListedProfileStatus(profile?.status)) return { visible: false, held: false };
  const visible = inboxPhotoVisible({ status: profile?.status, hideUntilAccept: profile?.hide_photo_until_accept, accepted });
  return { visible, held: !visible };
}

export function interestPhotoAlbums(rows: PrimaryPhotoRow[]) {
  const albums = new Map<string, string[]>();
  const primary = new Map<string, string>();
  for (const row of rows) {
    const path = row.storage_path?.trim();
    if (!path) continue;
    const album = albums.get(row.profile_id) ?? [];
    if (!album.includes(path) && album.length < 3) album.push(path);
    albums.set(row.profile_id, album);
    if (row.is_primary) primary.set(row.profile_id, path);
  }
  for (const [id, path] of primary) {
    albums.set(id, [path, ...(albums.get(id) ?? []).filter((item) => item !== path)].slice(0, 3));
  }
  return albums;
}
