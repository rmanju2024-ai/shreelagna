import type { SupabaseClient } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { listOwnProfiles, type OwnProfileListRow } from "@/lib/profile/own-profile";

export function workingProfileId(activeId: string | null | undefined, ownIds: string[]): string | null {
  if (ownIds.length === 0) return null;
  if (ownIds.length === 1) return ownIds[0] ?? null;
  if (activeId && ownIds.includes(activeId)) return activeId;
  return null;
}

export function mustPickWorkingProfile(activeId: string | null | undefined, ownIds: string[]): boolean {
  return ownIds.length > 1 && !workingProfileId(activeId, ownIds);
}

export async function syncSingleActiveProfile(
  supabase: SupabaseClient,
  userId: string,
  activeId: string | null | undefined,
  onlyId: string,
) {
  if (activeId === onlyId) return;
  await supabase.from("app_users").update({ active_profile_id: onlyId }).eq("id", userId);
}

export type WorkingProfileResolved =
  | { ok: true; id: string; listed: OwnProfileListRow[] }
  | { ok: false; reason: "none" | "pick" | "error" };

/** Soft resolve — never redirects. Use before Suspense; map reason to redirect/UI yourself. */
export async function resolveWorkingProfile(
  supabase: SupabaseClient,
  me: { id: string; active_profile_id?: string | null },
): Promise<WorkingProfileResolved> {
  try {
    const listed = await listOwnProfiles(supabase, me.id, { throwOnError: true });
    const ids = listed.map((row) => row.id);
    if (ids.length === 0) return { ok: false, reason: "none" };
    const id = workingProfileId(me.active_profile_id, ids);
    if (!id) return { ok: false, reason: "pick" };
    if (ids.length === 1 && me.active_profile_id !== id) {
      after(async () => {
        await syncSingleActiveProfile(supabase, me.id, me.active_profile_id, id);
      });
    }
    return { ok: true, id, listed };
  } catch {
    return { ok: false, reason: "error" };
  }
}

export async function requireWorkingProfile(
  supabase: SupabaseClient,
  me: { id: string; active_profile_id?: string | null },
): Promise<{ id: string; listed: OwnProfileListRow[] }> {
  const resolved = await resolveWorkingProfile(supabase, me);
  if (!resolved.ok) {
    if (resolved.reason === "pick") redirect("/?pick=1");
    if (resolved.reason === "error") throw new Error("Could not load your profiles.");
    redirect("/app/profiles/new");
  }
  return { id: resolved.id, listed: resolved.listed };
}
