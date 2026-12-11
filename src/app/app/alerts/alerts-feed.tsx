import { loadBlockedProfileIds } from "@/lib/safety/blocked";
import { ensureAppUser, getAuth } from "@/lib/auth/session";
import { alertHeadline, alertWhen } from "@/lib/match/alert-copy";
import { alertOpenHref } from "@/lib/match/alert-open";
import { effectiveInterestStatus } from "@/lib/match/interest-status";
import { inboxPhotoVisible } from "@/lib/match/photo-privacy";
import { displayFirstName } from "@/lib/profile/options";
import { noticeProfileListed } from "@/lib/notify/house-notice";
import { isMissingColumnError } from "@/lib/profile/db-errors";
import { publicMediaUrl } from "@/lib/match/inbox-card";
import { createServiceClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { matchingToolsLocked, workingProfileStatus } from "@/lib/profile/visibility";
import { requireWorkingProfile } from "@/lib/profile/working-profile";
import { profileOpenHref, withProfileFrom } from "@/lib/ui/dismiss";
import { AlertsList } from "@/app/app/alerts/alerts-list";

/** After Marriage fixed / Closed, keep chat/account/help links only — no other-member peeks. */
function alertHrefWhenMatchingLocked(href: string | null): string | null {
  if (!href) return null;
  if (
    href.startsWith("/app/chat")
    || href.startsWith("/app/account")
    || href.startsWith("/app/profiles/")
    || href.startsWith("/about")
    || href.startsWith("/contact")
  ) {
    return href;
  }
  return null;
}

type NoticeRow = {
  id: string;
  kind: string;
  title: string;
  body: string;
  href: string | null;
  created_at: string;
  read_at: string | null;
  match_profile_id: string | null;
};

function alertProfileBatches(ids: string[]) {
  const batches: string[][] = [];
  for (let index = 0; index < ids.length; index += 100) batches.push(ids.slice(index, index + 100));
  return batches;
}

/** Activity feed used by the Alerts page and the Inbox Alerts tab. */
export async function AlertsFeed() {
  const { supabase, user } = await getAuth();
  if (!supabase || !user) redirect("/login?next=/app/alerts");
  const me = await ensureAppUser(supabase, user);
  if (!me) redirect("/login?error=account");
  const working = await requireWorkingProfile(supabase, me);
  const matchingLocked = matchingToolsLocked(workingProfileStatus(working));
  const media = createServiceClient() ?? supabase;
  const since = new Date();
  since.setMonth(since.getMonth() - 6);
  const noticeSelect = "id, kind, title, body, href, created_at, read_at, match_profile_id";
  const batchSize = 100;
  const maxNoticePages = 2;
  const loadHistoryPage = (from: number, legacy: boolean) => {
    const query = media.from("notices").select(noticeSelect)
      .eq("user_id", me.id).neq("kind", "chat").gte("created_at", since.toISOString());
    if (!legacy) query.or(`for_profile_id.eq.${working.id},for_profile_id.is.null`);
    return query.order("created_at", { ascending: false }).order("id", { ascending: false })
      .range(from, from + batchSize - 1);
  };
  const noticeRows = new Map<string, NoticeRow>();
  let legacy = false;
  let loadFailed = false;
  for (let pageIndex = 0, from = 0; pageIndex < maxNoticePages; pageIndex += 1, from += batchSize) {
    let result = await loadHistoryPage(from, legacy);
    if (from === 0 && isMissingColumnError(result.error, "for_profile_id")) {
      legacy = true;
      result = await loadHistoryPage(from, legacy);
    }
    if (result.error) {
      loadFailed = true;
      break;
    }
    const page = result.data ?? [];
    for (const row of page) if (!noticeRows.has(row.id)) noticeRows.set(row.id, row);
    if (page.length < batchSize) break;
  }
  const listed = [...noticeRows.values()];
  const profileIds = [...new Set(listed.map((row) => row.match_profile_id).filter(Boolean))] as string[];
  const batches = alertProfileBatches(profileIds);
  const loadProfiles = async () => {
    const base = "id, status, subject_full_name, member_code";
    return (await Promise.all(batches.map(async (ids) => {
      const rich = await media.from("profiles").select(`${base}, hide_photo_until_accept`).in("id", ids);
      if (!isMissingColumnError(rich.error, "hide_photo_until_accept") && !isMissingColumnError(rich.error, "member_code")) {
        return rich.data ?? [];
      }
      type AlertProfileRow = {
        id: string;
        status: string | null;
        subject_full_name: string | null;
        hide_photo_until_accept?: boolean | null;
        member_code?: string | null;
      };
      const retry = isMissingColumnError(rich.error, "member_code")
        ? await media.from("profiles").select("id, status, subject_full_name, hide_photo_until_accept").in("id", ids)
        : await media.from("profiles").select("id, status, subject_full_name, member_code, hide_photo_until_accept").in("id", ids);
      if (!isMissingColumnError(retry.error, "hide_photo_until_accept")) {
        return ((retry.data ?? []) as unknown as AlertProfileRow[]).map((row) => ({
          ...row,
          member_code: row.member_code ?? null,
        }));
      }
      const { data } = await media.from("profiles").select("id, status, subject_full_name").in("id", ids);
      return (data ?? []).map((row) => ({ ...row, hide_photo_until_accept: null, member_code: null }));
    }))).flat();
  };
  const [visibleProfiles, { data: interestPairs }, blocked] = await Promise.all([
    loadProfiles(),
    profileIds.length
      ? supabase.from("interests").select("from_profile_id, to_profile_id, status, created_at")
        .or(`from_profile_id.eq.${working.id},to_profile_id.eq.${working.id}`)
      : Promise.resolve({
          data: [] as { from_profile_id: string; to_profile_id: string; status: string; created_at: string }[],
        }),
    loadBlockedProfileIds(media, [working.id]),
  ]);
  const allowed = new Set(
    visibleProfiles
      .filter((row) => noticeProfileListed(row.status) && !blocked.has(row.id))
      .map((row) => row.id),
  );
  const alerts = listed.filter((row) => !row.match_profile_id || allowed.has(row.match_profile_id));
  const viewerName = new Map(
    visibleProfiles.map((row) => [String(row.id), String(row.subject_full_name ?? "")]),
  );
  const memberCodes = new Map(
    visibleProfiles.map((row) => [
      String(row.id),
      String((row as { member_code?: string | null }).member_code ?? "").trim(),
    ]),
  );
  const owned = new Set(working.listed.map(({ id }) => id));
  const accepted = new Set<string>();
  const closedPeers = new Set<string>();
  for (const row of interestPairs ?? []) {
    const peer = row.from_profile_id === working.id ? row.to_profile_id : row.from_profile_id;
    if (!peer || peer === working.id) continue;
    const status = effectiveInterestStatus(row.status, row.created_at);
    if (status === "accepted") accepted.add(peer);
    // Declined / deleted: keep the alert history, but do not reopen that profile from Alerts.
    if (status === "declined" || status === "deleted") closedPeers.add(peer);
  }
  const photoAllowed = new Set(visibleProfiles.filter((row) => inboxPhotoVisible({
    status: row.status,
    own: owned.has(row.id),
    hideUntilAccept: row.hide_photo_until_accept,
    accepted: accepted.has(row.id),
    blocked: blocked.has(row.id),
  })).map((row) => row.id));
  const photos = (await Promise.all(alertProfileBatches([...photoAllowed]).map(async (ids) => {
    const { data } = await media.from("media").select("profile_id, storage_path, created_at")
      .eq("kind", "photo").eq("status", "approved").in("profile_id", ids).order("created_at");
    return data ?? [];
  }))).flat();
  const photoMap = new Map<string, string>();
  for (const row of photos ?? []) {
    if (photoAllowed.has(row.profile_id) && !photoMap.has(row.profile_id) && row.storage_path) photoMap.set(row.profile_id, row.storage_path);
  }
  return (
    <AlertsList
      key={working.id}
      profileId={working.id}
      loadFailed={loadFailed}
      alerts={alerts.map((note) => {
        const storedViewer = note.kind === "profile_view" ? viewerName.get(note.match_profile_id ?? "") : "";
        const liveName = storedViewer ? displayFirstName(storedViewer) : "";
        const { name, detail } = alertHeadline(note.kind, liveName || note.title, note.body);
        const rawHref = note.href
          ? withProfileFrom(note.href, "alerts")
          : note.match_profile_id
            ? profileOpenHref(note.match_profile_id, "alerts")
            : null;
        const gatedHref = alertOpenHref({
          href: rawHref,
          matchProfileId: note.match_profile_id,
          closedPeerIds: closedPeers,
        });
        const profileId = note.match_profile_id;
        const profileLabel = profileId
          ? displayFirstName(viewerName.get(profileId) || "") || "Your profile"
          : "Your profile";
        const memberCode = profileId ? memberCodes.get(profileId) || "" : "";
        const expertPopup = note.kind === "staff_review"
          ? {
              note: String(note.body ?? "").trim() || detail,
              profileName: profileLabel,
              memberCode,
              profileHref: matchingLocked
                ? alertHrefWhenMatchingLocked(gatedHref ?? `/app/profiles/${profileId}`)
                : (gatedHref ?? (profileId ? `/app/profiles/${profileId}` : null)),
            }
          : null;
        return {
          id: note.id,
          unread: !note.read_at,
          name,
          detail,
          when: alertWhen(note.created_at),
          createdAt: note.created_at,
          photo: publicMediaUrl(photoMap.get(note.match_profile_id ?? "")),
          // Expert notes open a popup instead of navigating away.
          href: expertPopup ? null : matchingLocked ? alertHrefWhenMatchingLocked(gatedHref) : gatedHref,
          kind: note.kind,
          expertPopup,
        };
      })}
    />
  );
}
