import { yearsFromDob } from "@/lib/profile/completeness";
import { pickPrimaryPhotoMap, publicMediaUrl } from "@/lib/match/inbox-card";
import { displayFirstName, profileKindLabel } from "@/lib/profile/options";

export const GUEST_PREVIEW_LIMIT = 6;

export type GuestPreviewQuery = {
  looking: "vadhu" | "vara" | null;
  ageMin: number | null;
  ageMax: number | null;
  state: string | null;
  city: string | null;
  religion: string | null;
};

export type GuestPreviewCard = {
  id: string;
  /** First name only — invite curiosity without exposing full identity. */
  name: string;
  kindLabel: string;
  age: number | null;
  city: string | null;
  state: string | null;
  religion: string | null;
  community: string | null;
  photoUrl: string | null;
  photoHidden: boolean;
};

function one(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function asInt(value: string | undefined, min: number, max: number): number | null {
  if (!value || !/^\d+$/.test(value)) return null;
  const n = Number(value);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function nestedName(value: unknown): string | null {
  const row: unknown = Array.isArray(value) ? value[0] : value;
  return row && typeof row === "object" && "name" in row ? text((row as { name?: unknown }).name) : null;
}

/** First name for guest teasers — skip seed prefixes like "Demo Aditya". */
export function guestPreviewFirstName(fullName: string | null | undefined): string {
  const cleaned = (fullName ?? "")
    .trim()
    .replace(/^(demo|test|sample)(\s+|$)/i, "")
    .trim();
  return displayFirstName(cleaned || "Member");
}

/** Homepage guest search params — never includes name or contact fields. */
export function parseGuestPreviewQuery(
  params: Record<string, string | string[] | undefined>,
): GuestPreviewQuery {
  const lookingRaw = one(params.looking)?.trim().toLowerCase();
  const looking = lookingRaw === "vadhu" || lookingRaw === "vara" ? lookingRaw : null;
  return {
    looking,
    ageMin: asInt(one(params.age_min), 18, 80),
    ageMax: asInt(one(params.age_max), 18, 80),
    state: text(one(params.state) ?? "") || null,
    city: text(one(params.city) ?? "") || null,
    religion: text(one(params.religion) ?? "") || null,
  };
}

export function guestPreviewActive(query: GuestPreviewQuery): boolean {
  return Boolean(query.looking);
}

function dobCeiling(ageMin: number | null): string | null {
  if (ageMin == null) return null;
  const d = new Date();
  d.setUTCFullYear(d.getUTCFullYear() - ageMin);
  return d.toISOString().slice(0, 10);
}

function dobFloor(ageMax: number | null): string | null {
  if (ageMax == null) return null;
  const d = new Date();
  d.setUTCFullYear(d.getUTCFullYear() - ageMax - 1);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/** Teaser cards for signed-out homepage search — first name only; contact stays locked. */
export async function loadGuestPreviewCards(query: GuestPreviewQuery): Promise<GuestPreviewCard[]> {
  if (!guestPreviewActive(query) || !query.looking) return [];
  try {
    const { createServiceClient } = await import("@/lib/supabase/server");
    const db = createServiceClient();
    if (!db) return [];

    let request = db
      .from("profiles")
      .select(
        "id, subject_full_name, profile_type, date_of_birth, current_city, current_state, native_state, hide_photo_until_accept, religions(name), communities(name), owner:app_users!profiles_created_by_fkey(role)",
      )
      .eq("status", "active")
      .eq("is_complete", true)
      .eq("profile_type", query.looking)
      .order("created_at", { ascending: false })
      .limit(40);

    const maxDob = dobCeiling(query.ageMin);
    const minDob = dobFloor(query.ageMax);
    if (maxDob) request = request.lte("date_of_birth", maxDob);
    if (minDob) request = request.gte("date_of_birth", minDob);
    if (query.state) {
      const state = query.state.replaceAll('"', "");
      request = request.or(`current_state.eq."${state}",native_state.eq."${state}"`);
    }
    if (query.city) request = request.eq("current_city", query.city.replaceAll('"', ""));

    const { data, error } = await request;
    if (error || !data?.length) return [];

    const religionNeedle = query.religion?.toLowerCase() ?? null;
    const rows = data.filter((row) => {
      const owner = Array.isArray(row.owner) ? row.owner[0] : row.owner;
      if (owner && typeof owner === "object" && "role" in owner && owner.role === "admin") return false;
      if (!religionNeedle) return true;
      return (nestedName(row.religions) ?? "").toLowerCase() === religionNeedle;
    }).slice(0, GUEST_PREVIEW_LIMIT);

    if (!rows.length) return [];

    const photoIds = rows
      .filter((row) => row.hide_photo_until_accept === false)
      .map((row) => String(row.id));
    const photoMap = new Map<string, string>();
    if (photoIds.length) {
      const { data: media } = await db
        .from("media")
        .select("profile_id, storage_path, is_primary")
        .eq("kind", "photo")
        .eq("status", "approved")
        .in("profile_id", photoIds);
      for (const [id, path] of pickPrimaryPhotoMap(media ?? [])) photoMap.set(id, path);
    }

    return rows.map((row) => {
      const id = String(row.id);
      const showPhoto = row.hide_photo_until_accept === false;
      const kind = row.profile_type === "vadhu" || row.profile_type === "vara" ? row.profile_type : null;
      return {
        id,
        name: guestPreviewFirstName(text(row.subject_full_name)),
        kindLabel: kind ? profileKindLabel(kind) : "Profile",
        age: text(row.date_of_birth) ? yearsFromDob(String(row.date_of_birth)) : null,
        city: text(row.current_city),
        state: text(row.current_state) ?? text(row.native_state),
        religion: nestedName(row.religions),
        community: nestedName(row.communities),
        photoUrl: showPhoto ? publicMediaUrl(photoMap.get(id)) : null,
        photoHidden: !showPhoto || !photoMap.has(id),
      };
    });
  } catch {
    return [];
  }
}
