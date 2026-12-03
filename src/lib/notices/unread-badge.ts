import { cache } from "react";
import { headers } from "next/headers";
import { loadBlockedProfileIds } from "@/lib/safety/blocked";
import { isListedProfileStatus } from "@/lib/profile/visibility";
import { collapseNotices, noticesForActiveProfiles, noticesForWorkingProfile } from "@/lib/match/collapse-notices";
import { pairCanChat } from "@/lib/match/interest-status";
import { workingProfileId } from "@/lib/profile/working-profile";
import { createServiceClient } from "@/lib/supabase/server";

type Thread = { id: string; profile_a: string; profile_b: string };
type Pair = { from_profile_id: string; to_profile_id: string; status: string; created_at: string };

/** Marks the open chat seen once per request, before any unread count. */
export const markOpenChatSeen = cache(async function markOpenChatSeen(profileId: string, userId: string) {
  const path = (await headers()).get("x-mc-path") ?? "";
  const openId = path.match(/^\/app\/chat\/([^/]+)/)?.[1];
  const db = createServiceClient();
  if (!openId || !profileId || !db) return;
  const seenAt = new Date().toISOString();
  await db.from("messages").update({ read_at: seenAt }).eq("thread_id", openId).neq("sender_profile_id", profileId).is("read_at", null);
  await db.from("notices").update({ read_at: seenAt }).eq("user_id", userId).eq("kind", "chat").eq("href", `/app/chat/${openId}`).is("read_at", null);
});

/** Header badge counts. Deduped per request so Inbox and the dock share one fetch. */
export const unreadNoticeBadge = cache(async function unreadNoticeBadge(userId: string) {
  const db = createServiceClient();
  if (!db) return { chatUnread: 0, alertUnread: 0, likesPending: 0 };

  const [noticeResult, ownResult, meResult] = await Promise.all([
    db
      .from("notices")
      .select("id, kind, href, match_profile_id, for_profile_id, created_at")
      .eq("user_id", userId)
      .is("read_at", null)
      .order("created_at", { ascending: false })
      .limit(80),
    db.from("profiles").select("id").eq("created_by", userId),
    db.from("app_users").select("active_profile_id").eq("id", userId).maybeSingle(),
  ]);
  if (noticeResult.error) throw noticeResult.error;
  if (ownResult.error) throw ownResult.error;
  const allOwnIds = (ownResult.data ?? []).map((profile) => profile.id);
  const workingId = workingProfileId(meResult.data?.active_profile_id, allOwnIds);
  const ownIds = workingId ? [workingId] : allOwnIds.length === 1 ? allOwnIds : [];
  const scoped = noticesForWorkingProfile(noticeResult.data ?? [], workingId, allOwnIds.length);
  const collapsed = collapseNotices(scoped);
  const profileIds = [...new Set(collapsed.map((row) => row.match_profile_id).filter(Boolean))] as string[];
  const ownList = ownIds.join(",");

  const [activeResult, threadResult, pairResult, blocked] = await Promise.all([
    profileIds.length
      ? db.from("profiles").select("id, status").in("id", profileIds)
      : Promise.resolve({ data: [] as { id: string }[], error: null }),
    ownIds.length
      ? db.from("threads").select("id, profile_a, profile_b").or(`profile_a.in.(${ownList}),profile_b.in.(${ownList})`)
      : Promise.resolve({ data: [] as Thread[], error: null }),
    ownIds.length
      ? db
          .from("interests")
          .select("from_profile_id, to_profile_id, status, created_at")
          .or(`from_profile_id.in.(${ownList}),to_profile_id.in.(${ownList})`)
      : Promise.resolve({ data: [] as Pair[], error: null }),
    loadBlockedProfileIds(db, ownIds),
  ]);
  if (activeResult.error) throw activeResult.error;
  if (threadResult.error) throw threadResult.error;
  if (pairResult.error) throw pairResult.error;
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
  const othersResult = otherIds.length
    ? await db.from("profiles").select("id, status").in("id", otherIds)
    : { data: [] as { id: string; status: string }[], error: null };
  if (othersResult.error) throw othersResult.error;
  const otherStatus = new Map((othersResult.data ?? []).map((profile) => [profile.id, profile.status]));
  await markOpenChatSeen(ownIds[0] ?? "", userId);
  const visibleThreadIds = threads
    .filter((thread) => {
      const other = ownIds.includes(thread.profile_a) ? thread.profile_b : thread.profile_a;
      return otherStatus.get(other) === "active" && !blocked.has(other) && pairCanChat((pairResult.data ?? []) as Pair[], thread.profile_a, thread.profile_b);
    })
    .map((thread) => thread.id);
  const unreadMessages = visibleThreadIds.length
    ? await db
        .from("messages")
        .select("thread_id, sender_profile_id")
        .in("thread_id", visibleThreadIds)
        .is("read_at", null)
    : { data: [] as { thread_id: string; sender_profile_id: string }[], error: null };
  if (unreadMessages.error) throw unreadMessages.error;
  const ownSetForChat = new Set(ownIds);
  const ownSet = new Set(ownIds);
  const likesPending = ((pairResult.data ?? []) as Pair[]).filter((row) => {
    if (!ownSet.has(row.to_profile_id) || ownSet.has(row.from_profile_id)) return false;
    if (blocked.has(row.from_profile_id)) return false;
    return String(row.status ?? "pending") === "pending";
  }).length;
  const chatsWaiting = new Set(
    (unreadMessages.data ?? [])
      .filter((row) => visibleThreadIds.includes(row.thread_id) && !ownSetForChat.has(row.sender_profile_id))
      .map((row) => row.thread_id),
  );
  return {
    chatUnread: chatsWaiting.size,
    alertUnread: open.filter((row) => row.kind !== "chat").length,
    likesPending,
  };
});
