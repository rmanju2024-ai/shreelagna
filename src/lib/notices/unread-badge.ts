import { cache } from "react";
import { headers } from "next/headers";
import { loadBlockedProfileIds } from "@/lib/safety/blocked";
import { isListedProfileStatus } from "@/lib/profile/visibility";
import { collapseNotices, noticesForActiveProfiles, noticesForWorkingProfile } from "@/lib/match/collapse-notices";
import { incomingUnread, waitingInterestCount } from "@/lib/match/chat-ui";
import { pairCanChat } from "@/lib/match/interest-status";
import { getAuth } from "@/lib/auth/session";
import { workingProfileId } from "@/lib/profile/working-profile";
import { syncProfileViewNotices } from "@/lib/notify/house-notice";
import { createServiceClient } from "@/lib/supabase/server";
import { after } from "next/server";

type Thread = { id: string; profile_a: string; profile_b: string };
type Pair = { from_profile_id: string; to_profile_id: string; status: string; created_at: string };

/** Marks one open chat seen. A background prefetch must not clear the unread number. */
export const markOpenChatSeen = cache(async function markOpenChatSeen(profileId: string, userId: string, threadId?: string) {
  const requestHeaders = await headers();
  const prefetch = requestHeaders.get("next-router-prefetch") === "1" || requestHeaders.get("purpose") === "prefetch";
  if (prefetch) return;
  const path = requestHeaders.get("x-mc-path") ?? "";
  const openId = threadId || path.match(/^\/app\/chat\/([^/]+)/)?.[1];
  const db = createServiceClient();
  if (!openId || !profileId || !db) return;
  const seenAt = new Date().toISOString();
  await db.from("messages").update({ read_at: seenAt }).eq("thread_id", openId).neq("sender_profile_id", profileId).is("read_at", null);
  await db.from("notices").update({ read_at: seenAt }).eq("user_id", userId).eq("kind", "chat").eq("href", `/app/chat/${openId}`).is("read_at", null);
});

/** Header badge counts. Deduped per request so Inbox and the dock share one fetch. */
export const unreadNoticeBadge = cache(async function unreadNoticeBadge(userId: string) {
  const { supabase } = await getAuth();
  const db = createServiceClient() ?? supabase;
  if (!db) return { chatUnread: 0, alertUnread: 0, likesPending: 0 };

  const [ownResult, meResult] = await Promise.all([
    db.from("profiles").select("id").eq("created_by", userId),
    db.from("app_users").select("active_profile_id").eq("id", userId).maybeSingle(),
  ]);
  const allOwnIds = (ownResult.data ?? []).map((profile) => profile.id);
  const workingId = workingProfileId(meResult.data?.active_profile_id, allOwnIds);
  if (workingId) {
    after(async () => {
      await syncProfileViewNotices(db, userId, workingId);
    });
  }
  const noticeResult = await db
    .from("notices")
    .select("id, kind, href, match_profile_id, for_profile_id, created_at")
    .eq("user_id", userId)
    .is("read_at", null)
    .order("created_at", { ascending: false })
    .limit(80);
  const ownIds = workingId ? [workingId] : allOwnIds;
  const scoped = noticesForWorkingProfile(noticeResult.data ?? [], workingId, allOwnIds.length);
  const collapsed = collapseNotices(scoped);
  const profileIds = [...new Set(collapsed.map((row) => row.match_profile_id).filter(Boolean))] as string[];
  const interestIds = allOwnIds.length ? allOwnIds : ownIds;
  const ownList = ownIds.join(",");
  const interestList = interestIds.join(",");

  const [activeResult, threadResult, pairResult, blocked] = await Promise.all([
    profileIds.length
      ? db.from("profiles").select("id, status").in("id", profileIds)
      : Promise.resolve({ data: [] as { id: string }[], error: null }),
    ownIds.length
      ? db.from("threads").select("id, profile_a, profile_b").or(`profile_a.in.(${ownList}),profile_b.in.(${ownList})`)
      : Promise.resolve({ data: [] as Thread[], error: null }),
    interestIds.length
      ? db
          .from("interests")
          .select("from_profile_id, to_profile_id, status, created_at")
          .or(`from_profile_id.in.(${interestList}),to_profile_id.in.(${interestList})`)
      : Promise.resolve({ data: [] as Pair[], error: null }),
    loadBlockedProfileIds(db, ownIds),
  ]);
  if (activeResult.error || threadResult.error || pairResult.error) {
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
  const threads = (threadResult.data ?? []) as Thread[];

  const otherIds = [...new Set(threads.map((thread) => (ownIds.includes(thread.profile_a) ? thread.profile_b : thread.profile_a)))];
  const countedThreadIds = threads.map((thread) => thread.id);
  const [othersResult, unreadMessages] = await Promise.all([
    otherIds.length
      ? db.from("profiles").select("id, status").in("id", otherIds)
      : Promise.resolve({ data: [] as { id: string; status: string }[], error: null }),
    countedThreadIds.length
      ? db
          .from("messages")
          .select("thread_id, sender_profile_id")
          .in("thread_id", countedThreadIds)
          .is("read_at", null)
      : Promise.resolve({ data: [] as { thread_id: string; sender_profile_id: string }[], error: null }),
  ]);
  if (othersResult.error) {
    /* Profile status is only used to hide closed chats. */
  }
  const otherStatus = new Map((othersResult.data ?? []).map((profile) => [profile.id, profile.status]));
  const visibleThreadIds = threads
    .filter((thread) => {
      const other = ownIds.includes(thread.profile_a) ? thread.profile_b : thread.profile_a;
      return otherStatus.get(other) === "active" && !blocked.has(other) && pairCanChat((pairResult.data ?? []) as Pair[], thread.profile_a, thread.profile_b);
    })
    .map((thread) => thread.id);
  const incomingLines = (unreadMessages.data ?? []).filter(
    (row) => !allOwnIds.includes(row.sender_profile_id),
  );
  const chatsWaiting = incomingUnread(incomingLines, allOwnIds, new Set(visibleThreadIds));
  const chatsFromNotices = new Set(
    (noticeResult.data ?? []).filter((row) => row.kind === "chat" && row.href).map((row) => row.href),
  );
  const messageCount = incomingLines.length;
  const likesPending = Math.max(
    waitingInterestCount((pairResult.data ?? []) as Pair[], interestIds, blocked),
    (noticeResult.data ?? []).filter((row) => row.kind === "interest_received" || row.kind === "interest").length,
  );
  return {
    chatUnread: Math.max(messageCount, chatsWaiting.size, chatsFromNotices.size),
    alertUnread: open.filter((row) => row.kind !== "chat").length,
    likesPending,
  };
});
