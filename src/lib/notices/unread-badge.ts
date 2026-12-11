import { cache } from "react";
import { after } from "next/server";
import { headers } from "next/headers";
import { loadBlockedProfileIds } from "@/lib/safety/blocked";
import { isListedProfileStatus } from "@/lib/profile/visibility";
import { collapseNotices, noticesForActiveProfiles, noticesForWorkingProfile } from "@/lib/match/collapse-notices";
import { getAuth } from "@/lib/auth/session";
import { revalidateInboxBadges } from "@/lib/notices/revalidate-inbox-badges";
import { workingProfileId } from "@/lib/profile/working-profile";
import { createServiceClient } from "@/lib/supabase/server";

/** Marks one open chat seen. A background prefetch must not clear the unread number. */
export const markOpenChatSeen = cache(async function markOpenChatSeen(
  profileId: string,
  userId: string,
  threadId?: string,
  openedAt?: string,
) {
  const requestHeaders = await headers();
  const prefetch = requestHeaders.get("next-router-prefetch") === "1"
    || requestHeaders.has("next-router-segment-prefetch")
    || /\bprefetch\b/.test(`${requestHeaders.get("purpose")} ${requestHeaders.get("sec-purpose")}`);
  if (prefetch) return false;
  const path = requestHeaders.get("x-mc-path") ?? "";
  const openId = threadId || path.match(/^\/app\/chat\/([^/]+)/)?.[1];
  const db = createServiceClient() ?? (await getAuth()).supabase;
  if (!openId || !profileId || !db) return false;
  const seenAt = new Date().toISOString();
  const through = openedAt ?? seenAt;
  const messages = await db.from("messages").update({ read_at: seenAt }, { count: "exact" })
    .eq("thread_id", openId).neq("sender_profile_id", profileId).is("read_at", null).lte("created_at", through);
  if (messages.error) return false;
  const notices = await db.from("notices").update({ read_at: seenAt }, { count: "exact" })
    .eq("user_id", userId).eq("kind", "chat").eq("href", `/app/chat/${openId}`).is("read_at", null).lte("created_at", through);
  const cleared = Boolean(messages.count || notices.count);
  if (cleared) {
    // Layout may have already rendered stale badges in this request; bust for the client refresh.
    after(() => {
      revalidateInboxBadges();
    });
  }
  return cleared;
});

/** Header badge counts. Deduped per request so Inbox and the dock share one fetch. */
export const unreadNoticeBadge = cache(async function unreadNoticeBadge(userId: string) {
  const { supabase, user } = await getAuth();
  const empty = { chatUnread: 0, alertUnread: 0, likesPending: 0 };
  if (!supabase || user?.id !== userId) return empty;
  const { data, error } = await supabase.rpc("inbox_activity_counts");
  if (!error) {
    const count = (value: unknown) => typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : 0;
    return {
      chatUnread: count(data?.chatUnread),
      alertUnread: count(data?.alertUnread),
      likesPending: count(data?.likesPending),
    };
  }
  // Keep the existing badges usable if the application briefly rolls out
  // before the migration reaches the database/API schema cache.
  if (error.code !== "PGRST202" && error.code !== "42883") return empty;
  return legacyUnreadBadge(userId, supabase);
});

async function legacyUnreadBadge(userId: string, supabase: NonNullable<Awaited<ReturnType<typeof getAuth>>["supabase"]>) {
  const db = createServiceClient() ?? supabase;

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
}
