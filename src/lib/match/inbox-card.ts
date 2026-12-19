import { lastOnlineLine } from "@/lib/profile/last-seen";
import { photosVisible } from "@/lib/match/photo-privacy";

export const PROFILE_PAGE_SIZE = 20;

export function pageCount(total: number, size = PROFILE_PAGE_SIZE): number {
  return Math.max(1, Math.ceil(Math.max(0, total) / size));
}

export function pageItems<T>(items: T[], page: number, size = PROFILE_PAGE_SIZE): T[] {
  const total = pageCount(items.length, size);
  const current = Math.min(Math.max(1, page), total);
  const start = (current - 1) * size;
  return items.slice(start, start + size);
}

export function inboxLastOnline(
  hide: boolean | null | undefined,
  iso: string | null | undefined,
  now = Date.now(),
  status?: string | null,
): string {
  if (status === "hidden") return "Profile is set Hidden";
  if (status != null && status !== "active") return "Profile is set Deleted";
  if (hide) return "Seen hidden";
  const line = lastOnlineLine(iso, null, now);
  if (!line) return "Not online";
  if (line === "Online now") return "Online";
  const body = line.replace(/^Last seen /, "");
  if (body.startsWith("today")) return "Seen today";
  if (body.startsWith("yesterday")) return "Seen yesterday";
  return `Seen ${body.split(" at ")[0]}`;
}

/** Render-safe convenience for server components that do not need a fixed test clock. */
export function inboxLastOnlineNow(
  hide: boolean | null | undefined,
  iso: string | null | undefined,
  status?: string | null,
): string {
  return inboxLastOnline(hide, iso, Date.now(), status);
}

export function inboxPhotoPath(args: {
  path?: string | null;
  hideUntilAccept?: boolean | null;
  accepted?: boolean;
  interestReceived?: boolean;
}): string | null {
  if (!args.path) return null;
  if (
    !photosVisible({
      hideUntilAccept: args.hideUntilAccept,
      accepted: args.accepted,
      interestReceived: args.interestReceived,
    })
  ) {
    return null;
  }
  return args.path;
}

export function publicMediaUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  if (!base) return null;
  return `${base}/storage/v1/object/public/profile-media/${path}`;
}

/**
 * A small copy of a photo for list cards. The original is a phone photo (often 0.5 to 3 MB); a card is about
 * 120 to 260 px wide, so Supabase resizes it to a few KB, as WebP where the browser supports it, and the
 * browser can cache it for an hour (the original is served "no-cache").
 */
export function thumbMediaUrl(path: string | null | undefined, width = 480): string | null {
  if (!path) return null;
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  if (!base) return null;
  return `${base}/storage/v1/render/image/public/profile-media/${path}?width=${width}&quality=72`;
}

export type PrimaryPhotoRow = {
  profile_id: string;
  storage_path: string | null;
  is_primary?: boolean | null;
};

export function pickPrimaryPhotoMap(rows: PrimaryPhotoRow[]): Map<string, string> {
  const first = new Map<string, string>();
  const primary = new Map<string, string>();
  for (const row of rows) {
    const path = row.storage_path?.trim();
    if (!path) continue;
    if (!first.has(row.profile_id)) first.set(row.profile_id, path);
    if (row.is_primary) primary.set(row.profile_id, path);
  }
  for (const [id, path] of primary) first.set(id, path);
  return first;
}
