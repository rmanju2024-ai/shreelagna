import { loadBlockedProfileIds, loadStaffBlockedProfileIds } from "@/lib/safety/blocked";
import { after } from "next/server";
import { cache } from "react";
import { redirect } from "next/navigation";
import { ChatThreadList } from "@/app/app/chat/chat-thread-list";
import { ensureAppUser, getAuth } from "@/lib/auth/session";
import { chatStamp, incomingUnread, latestByThread, pickFirstChat, previewText, unreadLabel } from "@/lib/match/chat-ui";
import { pickPrimaryPhotoMap, publicMediaUrl } from "@/lib/match/inbox-card";
import { pairCanChat } from "@/lib/match/interest-status";
import { displayFirstName } from "@/lib/profile/options";
import { requireWorkingProfile } from "@/lib/profile/working-profile";
import { createServiceClient } from "@/lib/supabase/server";

/** One shared, per-request load of the chat list (sidebar and first-chat redirect reuse it). */
const loadChatData = cache(async () => {
  const { supabase, user } = await getAuth();
  if (!supabase || !user) redirect("/login?next=/app/chat");
  const me = await ensureAppUser(supabase, user);
  if (!me) redirect("/login?error=account");

  const working = await requireWorkingProfile(supabase, me);
  const ids = [working.id];
  const [{ data: threads }, { data: chatRows }] = await Promise.all([
    ids.length
      ? supabase
          .from("threads")
          .select("id, profile_a, profile_b, created_at")
          .or(`profile_a.in.(${ids.join(",")}),profile_b.in.(${ids.join(",")})`)
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: [] as { id: string; profile_a: string; profile_b: string; created_at: string }[] }),
    ids.length
      ? supabase
          .from("interests")
          .select("from_profile_id, to_profile_id, status, created_at")
          .or(`from_profile_id.in.(${ids.join(",")}),to_profile_id.in.(${ids.join(",")})`)
      : Promise.resolve({ data: [] as { from_profile_id: string; to_profile_id: string; status: string; created_at: string }[] }),
  ]);
  const acceptedThreads = (threads ?? []).filter((thread) => pairCanChat(chatRows ?? [], thread.profile_a, thread.profile_b));
  const otherIds = [...new Set(acceptedThreads.map((t) => (ids.includes(t.profile_a) ? t.profile_b : t.profile_a)))];
  const media = createServiceClient() ?? supabase;

  const [{ data: names }, { data: msgs }, { data: unreadMsgs }, { data: chatNotes }, photoRows, blocked, staffBlocked] = await Promise.all([
    otherIds.length
      ? supabase.from("profiles").select("id, subject_full_name, status").in("id", otherIds)
      : Promise.resolve({ data: [] as { id: string; subject_full_name: string | null; status: string }[] }),
    acceptedThreads.length
      ? supabase
          .from("messages")
          .select("thread_id, body, created_at")
          .in("thread_id", acceptedThreads.map((thread) => thread.id))
          .order("created_at", { ascending: false })
          .limit(120)
      : Promise.resolve({ data: [] as { thread_id: string; body: string; created_at: string }[] }),
    acceptedThreads.length
      ? media
          .from("messages")
          .select("thread_id, sender_profile_id")
          .in("thread_id", acceptedThreads.map((thread) => thread.id))
          .is("read_at", null)
          .limit(200)
      : Promise.resolve({ data: [] as { thread_id: string; sender_profile_id: string }[] }),
    media
      .from("notices")
      .select("href")
      .eq("user_id", me.id)
      .eq("kind", "chat")
      .is("read_at", null)
      .limit(80),
    otherIds.length
      ? media
          .from("media")
          .select("profile_id, storage_path, created_at, is_primary")
          .eq("kind", "photo")
          .eq("status", "approved")
          .in("profile_id", otherIds)
          .order("created_at")
          .then((first) =>
            first.error
              ? media.from("media").select("profile_id, storage_path").eq("kind", "photo").eq("status", "approved").in("profile_id", otherIds).then((r) => r.data ?? [])
              : (first.data ?? []),
          )
      : Promise.resolve([]),
    loadBlockedProfileIds(media, ids),
    loadStaffBlockedProfileIds(media, ids),
  ]);
  const nameMap = new Map((names ?? []).map((n) => [n.id, n]));
  // A hidden/deleted match cannot be opened, so it must not remain as a
  // conversation or produce an unread-message badge.
  const openThreads = acceptedThreads.filter((thread) => {
    const other = ids.includes(thread.profile_a) ? thread.profile_b : thread.profile_a;
    const status = nameMap.get(other)?.status;
    return status === "active" || blocked.has(other);
  });
  const visibleThreadIds = new Set(openThreads.map((thread) => thread.id));
  const closedChatHrefs = acceptedThreads
    .filter((thread) => !visibleThreadIds.has(thread.id))
    .map((thread) => `/app/chat/${thread.id}`);
  // Retire the actual unread records as well. This prevents the global header
  // badge from resurfacing if its independent badge query runs before this
  // sidebar is rendered on a future request.
  if (closedChatHrefs.length) {
    after(async () => {
      await supabase
        .from("notices")
        .update({ read_at: new Date().toISOString() })
        .eq("user_id", me.id)
        .eq("kind", "chat")
        .is("read_at", null)
        .in("href", closedChatHrefs);
    });
  }
  const lastMap = latestByThread(msgs ?? []);
  const unreadMap = incomingUnread(unreadMsgs ?? [], ids, visibleThreadIds);
  for (const note of chatNotes ?? []) {
    const threadId = String(note.href ?? "").match(/^\/app\/chat\/([^/]+)/)?.[1];
    if (threadId && visibleThreadIds.has(threadId) && !unreadMap.has(threadId)) unreadMap.set(threadId, 1);
  }
  const photoMap = pickPrimaryPhotoMap(photoRows as never);
  return { ids, openThreads, nameMap, lastMap, unreadMap, photoMap, blocked, staffBlocked };
});

/** Left column of the chat screen: every accepted conversation, newest first. */
export async function ChatSidebar({ activeId }: { activeId?: string; autoOpen?: boolean }) {
  const { ids, openThreads, nameMap, lastMap, unreadMap, photoMap, blocked, staffBlocked } = await loadChatData();
  void activeId;
  const threads = openThreads.map((thread) => {
    const other = ids.includes(thread.profile_a) ? thread.profile_b : thread.profile_a;
    const row = nameMap.get(other);
    const name = displayFirstName(row?.subject_full_name ?? "Match");
    const last = lastMap.get(thread.id);
    const readOnly = blocked.has(other) && !staffBlocked.has(other);
    return {
      id: thread.id,
      name,
      photo: publicMediaUrl(photoMap.get(other)),
      stamp: chatStamp(last?.created_at || thread.created_at),
      preview: previewText(last?.body),
      unread: readOnly ? "" : unreadLabel(unreadMap.get(thread.id) ?? 0),
      readOnly,
    };
  });

  return (
    <aside className="wc-side" aria-label="Conversations">
      <header className="wc-side-head">
        <h1>Chats</h1>
        <p>
          {openThreads.length} {openThreads.length === 1 ? "match" : "matches"}
        </p>
      </header>
      {threads.length ? <ChatThreadList threads={threads} /> : <p className="wa-empty">No accepted chats yet.</p>}
    </aside>
  );
}

export function ChatSidebarSkeleton() {
  return (
    <aside className="wc-side" aria-busy="true">
      <header className="wc-side-head">
        <div>
          <p className="wc-loading-label">Your circle</p>
          <h1>Chats</h1>
        </div>
        <span className="wc-loading-status">
          <i aria-hidden />
          Syncing
        </span>
      </header>
      <div className="wc-skel">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="wc-skel-row">
            <i className="wc-skel-avatar" />
            <span>
              <b />
              <em />
            </span>
          </div>
        ))}
      </div>
    </aside>
  );
}

/** Id of the newest open conversation whose other profile is active (null when none). */
export async function firstChatId(): Promise<string | null> {
  const { ids, openThreads, nameMap } = await loadChatData();
  return pickFirstChat(openThreads, ids, nameMap)?.id ?? null;
}

/** Id of an open conversation with this other profile, if any. */
export async function threadIdWith(otherId: string): Promise<string | null> {
  if (!otherId) return null;
  const { ids, openThreads } = await loadChatData();
  const hit = openThreads.find(
    (thread) =>
      (ids.includes(thread.profile_a) && thread.profile_b === otherId) ||
      (ids.includes(thread.profile_b) && thread.profile_a === otherId),
  );
  return hit?.id ?? null;
}

/** Number of conversations that can actually be opened by the member. */
export async function openChatCount(): Promise<number> {
  return (await loadChatData()).openThreads.length;
}