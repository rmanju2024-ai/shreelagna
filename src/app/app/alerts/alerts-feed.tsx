import { loadBlockedProfileIds } from "@/lib/safety/blocked";
import { after } from "next/server";
import { ensureAppUser, getAuth } from "@/lib/auth/session";
import { alertHeadline, alertWhen } from "@/lib/match/alert-copy";
import { displayFirstName } from "@/lib/profile/options";
import { noticesForWorkingProfile } from "@/lib/match/collapse-notices";
import { noticeProfileListed, recordStaffReviewNotice, syncProfileViewNotices } from "@/lib/notify/house-notice";
import { listOwnProfiles } from "@/lib/profile/own-profile";
import { publicMediaUrl } from "@/lib/match/inbox-card";
import { createServiceClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { requireWorkingProfile } from "@/lib/profile/working-profile";
import { profileOpenHref, withProfileFrom } from "@/lib/ui/dismiss";
import { AlertsList } from "@/app/app/alerts/alerts-list";

/** Activity feed used by the Alerts page and the Inbox Alerts tab. */
export async function AlertsFeed() {
  const { supabase, user } = await getAuth();
  if (!supabase || !user) redirect("/login?next=/app/alerts");
  const me = await ensureAppUser(supabase, user);
  if (!me) redirect("/login?error=account");
  const working = await requireWorkingProfile(supabase, me);
  const media = createServiceClient() ?? supabase;
  await syncProfileViewNotices(media, me.id, working.id);
  const since = new Date();
  since.setMonth(since.getMonth() - 6);
  const noticeSelect = "id, kind, title, body, href, created_at, read_at, match_profile_id, for_profile_id";
  const listedNotices = await media
    .from("notices")
    .select(noticeSelect)
    .eq("user_id", me.id)
    .neq("kind", "chat")
    .gte("created_at", since.toISOString())
    .order("created_at", { ascending: false });
  const notices = listedNotices.error
    ? (
        await media
          .from("notices")
          .select("id, kind, title, body, href, created_at, read_at, match_profile_id")
          .eq("user_id", me.id)
          .neq("kind", "chat")
          .gte("created_at", since.toISOString())
          .order("created_at", { ascending: false })
      ).data
    : listedNotices.data;
  const scoped = (notices ?? []).filter((row) => {
    if (row.kind === "profile_view") return true;
    return noticesForWorkingProfile([row], working.id, working.listed.length).length > 0;
  });
  const listed = [...scoped].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  const profileIds = [...new Set(listed.map((row) => row.match_profile_id).filter(Boolean))] as string[];
  // Independent lookups run together instead of one after another.
  const [{ data: visibleProfiles }, { data: photos }, blocked] = await Promise.all([
    profileIds.length
      ? media.from("profiles").select("id, status, subject_full_name").in("id", profileIds)
      : Promise.resolve({ data: [] as { id: string; status?: string }[] }),
    profileIds.length
      ? media.from("media").select("profile_id, storage_path, created_at").eq("kind", "photo").eq("status", "approved").in("profile_id", profileIds).order("created_at")
      : Promise.resolve({ data: [] as { profile_id: string; storage_path: string | null }[] }),
    loadBlockedProfileIds(media, [working.id]),
  ]);
  const hidden = new Set(
    (visibleProfiles ?? [])
      .filter((row) => !noticeProfileListed((row as { status?: string }).status) || blocked.has(row.id))
      .map((row) => row.id),
  );
  const alerts = listed.filter((row) => !row.match_profile_id || !hidden.has(row.match_profile_id));
  const viewerName = new Map(
    (visibleProfiles ?? []).map((row) => [
      String(row.id),
      String((row as { subject_full_name?: string | null }).subject_full_name ?? ""),
    ]),
  );
  const photoMap = new Map<string, string>();
  for (const row of photos ?? []) if (!photoMap.has(row.profile_id) && row.storage_path) photoMap.set(row.profile_id, row.storage_path);
  const readAt = new Date().toISOString();
  // Marking as read happens after the page is sent; it is scoped to this member and never blocks the view.
  after(async () => {
    await media.from("notices").delete().eq("user_id", me.id).neq("kind", "chat").lt("created_at", since.toISOString());
    let mark = media.from("notices").update({ read_at: readAt }).eq("user_id", me.id).neq("kind", "chat").is("read_at", null);
    if (working.listed.length > 1) mark = mark.eq("for_profile_id", working.id);
    await mark;
    const own = await listOwnProfiles(media, me.id);
    const ownIds = own.map((row) => row.id);
    if (ownIds.length) {
      const { data: reviewNotes } = await media.from("profiles").select("id, trust_review_note").in("id", ownIds);
      for (const row of reviewNotes ?? []) {
        const comment = String(row.trust_review_note ?? "").trim();
        if (!comment) continue;
        await recordStaffReviewNotice(media, { userId: me.id, profileId: String(row.id), body: comment });
      }
    }
  });
  return (
    <AlertsList
      alerts={alerts.map((note) => {
        const storedViewer = note.kind === "profile_view" ? viewerName.get(note.match_profile_id ?? "") : "";
        const liveName = storedViewer ? displayFirstName(storedViewer) : "";
        const { name, detail } = alertHeadline(note.kind, liveName || note.title, note.body);
        const href = note.href
          ? withProfileFrom(note.href, "alerts")
          : note.match_profile_id
            ? profileOpenHref(note.match_profile_id, "alerts")
            : null;
        return {
          id: note.id,
          unread: !note.read_at,
          name,
          detail,
          when: alertWhen(note.created_at),
          createdAt: note.created_at,
          photo: publicMediaUrl(photoMap.get(note.match_profile_id ?? "")),
          href,
          kind: note.kind,
        };
      })}
    />
  );
}
