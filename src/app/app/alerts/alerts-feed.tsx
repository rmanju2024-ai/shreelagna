import { loadBlockedProfileIds } from "@/lib/safety/blocked";
import Link from "next/link";
import { after } from "next/server";
import { ChatAvatar } from "@/app/app/chat/chat-avatar";
import { ensureAppUser, getAuth } from "@/lib/auth/session";
import { alertHeadline, alertWhen, interestAcceptedOwnCopy, interestReceivedCopy, interestSentCopy, profileViewedCopy } from "@/lib/match/alert-copy";
import { noticesForWorkingProfile } from "@/lib/match/collapse-notices";
import { displayFirstName } from "@/lib/profile/options";
import { canAlertProfileView } from "@/lib/match/profile-settings";
import { memberHoldSentence } from "@/lib/desk/media-review";
import { noticeProfileListed, recordCollapsibleNotice, recordStaffReviewNotice } from "@/lib/notify/house-notice";
import { listOwnProfiles } from "@/lib/profile/own-profile";
import { publicMediaUrl } from "@/lib/match/inbox-card";
import { createServiceClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { requireWorkingProfile } from "@/lib/profile/working-profile";
import { profileOpenHref, withProfileFrom } from "@/lib/ui/dismiss";

const alertStyle = (kind: string) => {
  if (kind === "interest_received" || kind === "interest_sent" || kind === "interest_reply") return { icon: "💌", tone: "interest" };
  if (kind === "interest_accepted") return { icon: "✨", tone: "accepted" };
  if (kind === "profile_view") return { icon: "👀", tone: "view" };
  if (kind === "shortlist") return { icon: "♥", tone: "shortlist" };
  if (kind === "contact_view") return { icon: "📇", tone: "contact" };
  if (kind === "match") return { icon: "💫", tone: "match" };
  if (kind === "media_hold" || kind === "staff_review") return { icon: "!", tone: "interest" };
  return { icon: "🔔", tone: "general" };
};

/** Activity feed used by the Alerts page and the Inbox Alerts tab. */
export async function AlertsFeed() {
  const { supabase, user } = await getAuth();
  if (!supabase || !user) redirect("/login?next=/app/alerts");
  const me = await ensureAppUser(supabase, user);
  if (!me) redirect("/login?error=account");
  const working = await requireWorkingProfile(supabase, me);
  const media = createServiceClient() ?? supabase;
  const own = await listOwnProfiles(media, me.id);
  const ownIds = own.map((row) => row.id);
  if (ownIds.length) {
    const { data: reviewNotes } = await media.from("profiles").select("id, trust_review_note, created_by").in("id", ownIds);
    for (const row of reviewNotes ?? []) {
      const comment = String(row.trust_review_note ?? "").trim();
      if (!comment) continue;
      await recordStaffReviewNotice(media, {
        userId: me.id,
        profileId: String(row.id),
        body: comment,
      });
    }
    const { data: rejected } = await media
      .from("media")
      .select("profile_id, review_reason")
      .in("profile_id", ownIds)
      .eq("status", "rejected");
    const seen = new Set<string>();
    for (const item of rejected ?? []) {
      const profileId = String(item.profile_id ?? "");
      if (!profileId || seen.has(profileId)) continue;
      seen.add(profileId);
      const row = own.find((profile) => profile.id === profileId);
      const sentence = memberHoldSentence(typeof item.review_reason === "string" ? item.review_reason : null, row?.status === "on_hold");
      await recordCollapsibleNotice(media, {
        userId: me.id,
        kind: "media_hold",
        title: row?.status === "on_hold" ? "Your profile is on hold" : "Photograph not accepted",
        body: sentence,
        href: `/app/profiles/${profileId}?edit=1&section=album`,
        forProfileId: profileId,
        matchProfileId: profileId,
      });
    }
  }
  const { data: mineInterests } = await media
    .from("interests")
    .select("id, from_profile_id, to_profile_id, status")
    .or(`from_profile_id.eq.${working.id},to_profile_id.eq.${working.id}`)
    .in("status", ["pending", "accepted"])
    .limit(40);
  const otherIds = [...new Set((mineInterests ?? []).map((row) => (row.from_profile_id === working.id ? row.to_profile_id : row.from_profile_id)).filter(Boolean))];
  const { data: otherNames } = otherIds.length
    ? await media.from("profiles").select("id, subject_full_name").in("id", otherIds)
    : { data: [] as { id: string; subject_full_name?: string | null }[] };
  const nameOf = new Map((otherNames ?? []).map((row) => [String(row.id), displayFirstName(row.subject_full_name ?? "") || "Someone"]));
  for (const row of mineInterests ?? []) {
    const outgoing = row.from_profile_id === working.id;
    const otherId = String(outgoing ? row.to_profile_id : row.from_profile_id);
    const copy = outgoing
      ? interestSentCopy(nameOf.get(otherId) || "Someone")
      : row.status === "accepted"
        ? interestAcceptedOwnCopy(nameOf.get(otherId) || "Someone")
        : interestReceivedCopy(nameOf.get(working.id) || "there", nameOf.get(otherId) || "Someone");
    if (!copy) continue;
    await recordCollapsibleNotice(media, {
      userId: me.id,
      kind: copy.kind,
      title: copy.title,
      body: copy.body,
      href: "/app/interests",
      matchProfileId: otherId,
      forProfileId: working.id,
    });
  }
  const since = new Date();
  since.setMonth(since.getMonth() - 6);
  const { data: ownProfile } = await media.from("profiles").select("notify_profile_views").eq("id", working.id).maybeSingle();
  if (canAlertProfileView(ownProfile)) {
    const { data: views } = await media
      .from("profile_views")
      .select("viewer_profile_id")
      .eq("viewed_profile_id", working.id)
      .order("viewed_at", { ascending: false })
      .limit(30);
    const viewerIds = [...new Set((views ?? []).map((row) => String(row.viewer_profile_id)).filter(Boolean))];
    if (viewerIds.length) {
      const { data: viewers } = await media.from("profiles").select("id, subject_full_name").in("id", viewerIds);
      const viewerName = new Map(
        (viewers ?? []).map((row) => [String(row.id), displayFirstName(row.subject_full_name ?? "") || "Someone"]),
      );
      await Promise.all(
        viewerIds.map((viewerId) => {
          const copy = profileViewedCopy(viewerName.get(viewerId) || "Someone");
          return recordCollapsibleNotice(media, {
            userId: me.id,
            kind: copy.kind,
            title: copy.title,
            body: copy.body,
            href: `/browse/${viewerId}`,
            matchProfileId: viewerId,
            forProfileId: working.id,
          });
        }),
      );
    }
  }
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
  const scoped = noticesForWorkingProfile(notices ?? [], working.id, working.listed.length);
  const listed = [...scoped].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  const profileIds = [...new Set(listed.map((row) => row.match_profile_id).filter(Boolean))] as string[];
  // Independent lookups run together instead of one after another.
  const [{ data: visibleProfiles }, { data: photos }, blocked] = await Promise.all([
    profileIds.length
      ? supabase.from("profiles").select("id, status").in("id", profileIds)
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
  const photoMap = new Map<string, string>();
  for (const row of photos ?? []) if (!photoMap.has(row.profile_id) && row.storage_path) photoMap.set(row.profile_id, row.storage_path);
  const readAt = new Date().toISOString();
  // Marking as read happens after the page is sent; it is scoped to this member and never blocks the view.
  after(async () => {
    let mark = media.from("notices").update({ read_at: readAt }).eq("user_id", me.id).neq("kind", "chat").is("read_at", null);
    if (working.listed.length > 1) mark = mark.eq("for_profile_id", working.id);
    await mark;
  });
  const shownAlerts = alerts; // unread ones stay highlighted this visit
  return (
    <div className="alerts-genz inbox-alerts">
      <ul className="alert-list alerts-genz-list">
        {shownAlerts.map((note) => {
          const unread = !note.read_at;
          const { name, detail } = alertHeadline(note.kind, note.title, note.body);
          const style = alertStyle(note.kind);
          const inner = <><span className={`alerts-genz-icon is-${style.tone}`} aria-hidden>{style.icon}</span><ChatAvatar name={name} src={publicMediaUrl(photoMap.get(note.match_profile_id ?? ""))} /><span className="alert-copy"><time className="alert-when" dateTime={note.created_at}>{alertWhen(note.created_at)}</time><span className="alert-line"><b>{name}</b> {detail}</span><span className="alerts-genz-meta"><span>Open →</span></span></span>{unread ? <span className="alert-dot" aria-label="Unread" /> : null}</>;
          const openHref = note.href
            ? withProfileFrom(note.href, "alerts")
            : note.match_profile_id
              ? profileOpenHref(note.match_profile_id, "alerts")
              : null;
          return <li key={note.id}>{openHref ? <Link href={openHref} className={`alert-card${unread ? " is-new" : ""}`}>{inner}</Link> : <div className={`alert-card${unread ? " is-new" : ""}`}>{inner}</div>}</li>;
        })}
      </ul>
      {!shownAlerts.length ? <div className="sx-empty alerts-genz-empty"><span aria-hidden>✦</span><div><h3>No alerts yet</h3></div></div> : null}
    </div>
  );
}
