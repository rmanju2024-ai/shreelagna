import { profileViewedCopy } from "@/lib/match/alert-copy";
import { revalidateInterestViews, upsertProfileView } from "@/lib/match/profile-view";
import { shouldDeliverProfileViewAlert } from "@/lib/match/profile-settings";
import { ensureAppUser, getAuth } from "@/lib/auth/session";
import { recordAndDeliverNotice } from "@/lib/notify/house-notice";
import { displayFirstName } from "@/lib/profile/options";
import { isListedProfileStatus, isPublicProfileStatus } from "@/lib/profile/visibility";
import { workingProfileId } from "@/lib/profile/working-profile";
import { createServiceClient } from "@/lib/supabase/server";

const done = () => new Response(null, { status: 204 });

/** Called by the profile page once a profile is really shown; never by a background preload. */
export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { id?: unknown };
    const id = typeof body.id === "string" ? body.id : "";
    if (!/^[0-9a-f-]{36}$/i.test(id)) return done();
    const { supabase, user } = await getAuth();
    if (!supabase || !user) return done();
    const me = await ensureAppUser(supabase, user);
    if (!me || me.role === "service" || me.role === "admin") return done();
    const db = createServiceClient() ?? supabase;

    const [mineRes, viewedRes] = await Promise.all([
      db.from("profiles").select("id, status, subject_full_name").eq("created_by", me.id),
      db.from("profiles").select("id, status, created_by, notify_profile_views").eq("id", id).maybeSingle(),
    ]);
    const list = (mineRes.data ?? []) as { id: string; status: string | null; subject_full_name: string | null }[];
    const workingId = workingProfileId(me.active_profile_id, list.map((row) => String(row.id)));
    const mine =
      list.find((row) => row.id === workingId) ??
      (list.length === 1 ? list.find((row) => isListedProfileStatus(row.status)) ?? list[0] : null) ??
      null;
    const viewed = viewedRes.data;
    if (!mine || !viewed || String(mine.id) === id || viewed.created_by === me.id) return done();
    if (!isPublicProfileStatus(viewed.status)) return done();

    const saved = await upsertProfileView(db, String(mine.id), id, new Date().toISOString());
    if (saved.ok) revalidateInterestViews();

    const ownerId = typeof viewed.created_by === "string" ? viewed.created_by : null;
    if (!ownerId) return done();
    const { data: owner } = await db.from("app_users").select("role").eq("id", ownerId).maybeSingle();
    if (
      shouldDeliverProfileViewAlert({
        notifyPref: viewed.notify_profile_views,
        profileStatus: viewed.status,
        ownerRole: owner?.role,
      })
    ) {
      const copy = profileViewedCopy(displayFirstName(mine.subject_full_name ?? "Someone"));
      await recordAndDeliverNotice(db, {
        userId: ownerId,
        kind: copy.kind,
        title: copy.title,
        body: copy.body,
        href: `/browse/${mine.id}`,
        matchProfileId: String(mine.id),
        forProfileId: id,
      });
    }
  } catch {
    // View tracking is best effort.
  }
  return done();
}
