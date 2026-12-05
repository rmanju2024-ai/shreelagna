import { cache } from "react";
import { headers } from "next/headers";
import { loadBlockedProfileIds } from "@/lib/safety/blocked";
import { isListedProfileStatus } from "@/lib/profile/visibility";
import { collapseNotices, noticesForActiveProfiles, noticesForWorkingProfile } from "@/lib/match/collapse-notices";
import { syncProfileViewNotices } from "@/lib/notify/house-notice";
import { getAuth } from "@/lib/auth/session";
import { workingProfileId } from "@/lib/profile/working-profile";
import { createServiceClient } from "@/lib/supabase/server";

/** Opening Alerts marks every alert read before the badge or the list is drawn. */
export const prepareAlertsView = cache(async function prepareAlertsView(userId: string) {
  const requestHeaders = await headers();
  const prefetch = requestHeaders.get("next-router-prefetch") === "1" || requestHeaders.get("purpose") === "prefetch";
  if (prefetch || !userId) return;
  const path = requestHeaders.get("x-mc-path") ?? "";
  if (path !== "/app/alerts" && !path.startsWith("/app/alerts/")) return;
  const db = createServiceClient() ?? (await getAuth()).supabase;
  if (!db) return;
  const [ownResult, meResult] = await Promise.all([
    db.from("profiles").select("id").eq("created_by", userId),
    db.from("app_users").select("active_profile_id").eq("id", userId).maybeSingle(),
  ]);
  const ownIds = (ownResult.data ?? []).map((profile) => profile.id);
  const workingId = workingProfileId(meResult.data?.active_profile_id, ownIds);
  if (workingId) await syncProfileViewNotices(db, userId, workingId);
  await db.from("notices").update({ read_at: new Date().toISOString() }).eq("user_id", userId).neq("kind", "chat").is("read_at", null);
});

/** Marks one open chat seen. A background prefetch must not clear the unread number. */
export const markOpenChatSeen = cache(async function markOpenChatSeen(profileId: string, userId: string, threadId?: string) {
  const requestHeaders = await headers();
  const prefetch = requestHeaders.get("next-router-prefetch") === "1" || requestHeaders.get("purpose") === "prefetch";
  if (prefetch) return;
  const path = requestHeaders.get("x-mc-path") ?? "";
  const openId = threadId || path.match(/^\/app\/chat\/([^/]+)/)?.[1];
  const db = createServiceClient() ?? (await getAuth()).supabase;
  if (!openId || !profileId || !db) return;
  const seenAt = new Date().toISOString();
  await db.from("messages").update({ read_at: seenAt }).eq("thread_id", openId).neq("sender_profile_id", profileId).is("read_at", null);
  await db.from("notices").update({ read_at: seenAt }).eq("user_id", userId).eq("kind", "chat").eq("href", `/app/chat/${openId}`).is("read_at", null);
});

/** Header badge counts. Deduped per request so Inbox and the dock share one fetch. */
export const unreadNoticeBadge = cache(async function unreadNoticeBadge(userId: string) {
  await prepareAlertsView(userId);
  const { supabase } = await getAuth();
  const db = createServiceClient() ?? supabase;
  if (!db) return { chatUnread: 0, alertUnread: 0, likesPending: 0 };

  const [ownResult, meResult] = await Promise.all([
    db.from("profiles").select("id").eq("created_by", userId),
    db.from("app_users").select("active_profile_id").eq("id", userId).maybeSingle(),
  ]);
  const allOwnIds = (ownResult.data ?? []).map((profile) => profile.id);
  const workingId = workingProfileId(meResult.data?.active_profile_id, allOwnIds);
  const noticeSelect = "id, kind, href, match_profile_id, for_profile_id, created_at";
  const noticeQuery = await db
    .from("notices")
    .select(noticeSelect)
    .eq("user_id", userId)
    .is("read_at", null)
    .order("created_at", { ascending: false })
    .limit(80);
  const noticeResult = noticeQuery.error
    ? await db
        .from("notices")
        .select("id, kind, href, match_profile_id, created_at")
        .eq("user_id", userId)
        .is("read_at", null)
        .order("created_at", { ascending: false })
        .limit(80)
    : noticeQuery;
  const ownIds = workingId ? [workingId] : allOwnIds;
  const scoped = noticesForWorkingProfile(noticeResult.data ?? [], workingId, allOwnIds.length);
  const collapsed = collapseNotices(scoped);
  const profileIds = [...new Set(collapsed.map((row) => row.match_profile_id).filter(Boolean))] as string[];
  const interestIds = allOwnIds.length ? allOwnIds : ownIds;
  const ownList = ownIds.join(",");

  const [activeResult, threadResult, likeResult, blocked] = await Promise.all([
    profileIds.length
      ? db.from("profiles").select("id, status").in("id", profileIds)
      : Promise.resolve({ data: [] as { id: string }[], error: null }),
    ownIds.length
      ? db.from("threads").select("id").or(`profile_a.in.(${ownList}),profile_b.in.(${ownList})`)
      : Promise.resolve({ data: [] as { id: string }[], error: null }),
    interestIds.length
      ? db.from("interests").select("id", { count: "exact", head: true }).in("to_profile_id", interestIds).eq("status", "pending")
      : Promise.resolve({ count: 0, error: null }),
    loadBlockedProfileIds(db, ownIds),
  ]);
  if (activeResult.error || threadResult.error || likeResult.error) {
    /* A failed side query must not wipe the Inbox number. */
  }
  const open = noticesForActiveProfiles(
    collapsed,
    new Set(
      (activeResult.data ?? [])
        .filter((row) => isListedProfileStatus((row as { status?: string }).status) && !blocked.has(row.id))
        .map((row) => row.id),
    ),
  );
  const threadIds = (threadResult.data ?? []).map((thread) => thread.id);
  const unreadMessages =
    threadIds.length && allOwnIds.length
      ? await db
          .from("messages")
          .select("id", { count: "exact", head: true })
          .in("thread_id", threadIds)
          .is("read_at", null)
          .not("sender_profile_id", "in", `(${allOwnIds.join(",")})`)
      : { count: 0 };
  const chatsFromNotices = new Set(
    (noticeResult.data ?? []).filter((row) => row.kind === "chat" && row.href).map((row) => row.href),
  );
  const likesFromNotices = (noticeResult.data ?? []).filter((row) => row.kind === "interest_received" || row.kind === "interest").length;
  return {
    chatUnread: Math.max(unreadMessages.count ?? 0, chatsFromNotices.size),
    alertUnread: open.filter((row) => row.kind !== "chat").length,
    likesPending: Math.max(likeResult.count ?? 0, likesFromNotices),
  };
});
