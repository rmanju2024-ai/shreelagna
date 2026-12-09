import { loadBlockedProfileIds, loadStaffBlockedProfileIds } from "@/lib/safety/blocked";
import { after } from "next/server";
import { cache } from "react";
import { ChatThreadList } from "@/app/app/chat/chat-thread-list";
import { ensureAppUser, getAuth } from "@/lib/auth/session";
import { chatBodyLine, chatStamp, incomingUnread, pickFirstChat, previewText, unreadLabel } from "@/lib/match/chat-ui";
import { pickPrimaryPhotoMap, publicMediaUrl } from "@/lib/match/inbox-card";
import { hasAcceptedInterest, pairCanChat } from "@/lib/match/interest-status";
import { inboxPhotoVisible } from "@/lib/match/photo-privacy";
import { displayFirstName } from "@/lib/profile/options";
import { isMissingColumnError } from "@/lib/profile/db-errors";
import { resolveWorkingProfile } from "@/lib/profile/working-profile";
import { createServiceClient } from "@/lib/supabase/server";

type ChatLoad = {
  ids: string[];
  openThreads: {
    id: string;
    profile_a: string;
    profile_b: string;
    created_at: string;
    messages: { body: string; created_at: string; deleted_at?: string | null }[];
  }[];
  nameMap: Map<string, { id: string; subject_full_name: string | null; status: string; hide_photo_until_accept: boolean | null }>;
  unreadMap: Map<string, number>;
  photoMap: Map<string, string>;
  blocked: Set<string>;
  staffBlocked: Set<string>;
  unavailable: boolean;
};

function emptyChatLoad(unavailable = true): ChatLoad {
  return {
    ids: [],
    openThreads: [],
    nameMap: new Map(),
    unreadMap: new Map(),
    photoMap: new Map(),
    blocked: new Set(),
    staffBlocked: new Set(),
    unavailable,
  };
}

function isNextNavigationError(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const digest = "digest" in error ? String((error as { digest?: unknown }).digest ?? "") : "";
  return digest.startsWith("NEXT_");
}

/** One shared, per-request load of the chat list (sidebar and first-chat redirect reuse it). */
const loadChatData = cache(async (): Promise<ChatLoad> => {
  try {
  const { supabase, user } = await getAuth();
  // Layout already gates auth/profile; soft-empty here so Suspense never sees redirects.
  if (!supabase || !user) return emptyChatLoad();
  const me = await ensureAppUser(supabase, user);
  if (!me) return emptyChatLoad();

  const working = await resolveWorkingProfile(supabase, me);
  if (!working.ok) return emptyChatLoad(working.reason === "error");
  const ids = [working.id];
  type Preview = { body: string; created_at: string; deleted_at?: string | null };
  type PreviewThread = { id: string; profile_a: string; profile_b: string; created_at: string; messages: Preview[] };
  const threadSelect = (withDeleted: boolean) => {
    const columns = withDeleted
      ? "id, profile_a, profile_b, created_at, messages(body, created_at, deleted_at)"
      : "id, profile_a, profile_b, created_at, messages(body, created_at)";
    return supabase
      .from("threads")
      .select(columns)
      .or(`profile_a.eq.${working.id},profile_b.eq.${working.id}`)
      .order("created_at", { ascending: false, referencedTable: "messages" })
      .order("id", { ascending: false, referencedTable: "messages" })
      .limit(1, { referencedTable: "messages" })
      .limit(40);
  };
  const [threadResult, interestResult] = await Promise.all([
    threadSelect(true).then((first) =>
      isMissingColumnError(first.error, "deleted_at") ? threadSelect(false) : first,
    ),
    supabase
      .from("interests")
      .select("from_profile_id, to_profile_id, status, created_at")
      .or(`from_profile_id.eq.${working.id},to_profile_id.eq.${working.id}`)
      .in("status", ["pending", "accepted"])
      .limit(120),
  ]);
  const acceptedThreads = ((threadResult.data ?? []) as PreviewThread[])
    .filter((thread) => pairCanChat(interestResult.data ?? [], thread.profile_a, thread.profile_b))
    .sort((a, b) => Date.parse(b.messages[0]?.created_at ?? b.created_at) - Date.parse(a.messages[0]?.created_at ?? a.created_at));
  const otherIds = [...new Set(acceptedThreads.map((t) => (ids.includes(t.profile_a) ? t.profile_b : t.profile_a)))];
  const media = createServiceClient() ?? supabase;
  const loadNames = async () => {
    if (!otherIds.length) return {
      data: [] as { id: string; subject_full_name: string | null; status: string; hide_photo_until_accept: boolean | null }[], error: null,
    };
    const columns = "id, subject_full_name, status";
    const result = await supabase.from("profiles").select(`${columns}, hide_photo_until_accept`).in("id", otherIds);
    if (!isMissingColumnError(result.error, "hide_photo_until_accept")) return result;
    const legacy = await supabase.from("profiles").select(columns).in("id", otherIds);
    return { ...legacy, data: legacy.data?.map((row) => ({ ...row, hide_photo_until_accept: null })) };
  };

  const [namesResult, { data: chatNotes }, photoRows, blocked, staffBlocked] = await Promise.all([
    loadNames(),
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
  const nameMap = new Map((namesResult.data ?? []).map((n) => [n.id, n]));
  // A hidden/deleted match cannot be opened, so it must not remain as a
  // conversation or produce an unread-message badge.
  const openThreads = acceptedThreads.filter((thread) => {
    const other = ids.includes(thread.profile_a) ? thread.profile_b : thread.profile_a;
    const profile = nameMap.get(other);
    return profile?.status === "active" || Boolean(profile && blocked.has(other) && !staffBlocked.has(other));
  });
  const visibleThreadIds = new Set(openThreads.map((thread) => thread.id));
  const closedChatHrefs = acceptedThreads
    .filter((thread) => !visibleThreadIds.has(thread.id))
    .map((thread) => `/app/chat/${thread.id}`);
  // Retire the actual unread records as well. This prevents the global header
  // badge from resurfacing if its independent badge query runs before this
  // sidebar is rendered on a future request.
  if (!namesResult.error && closedChatHrefs.length) {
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
  const unreadThreadIds = openThreads.filter((thread) => {
    const other = ids.includes(thread.profile_a) ? thread.profile_b : thread.profile_a;
    return !blocked.has(other);
  }).map((thread) => thread.id);
  const unreadMap = new Map<string, number>();
  const batchSize = 100;
  const maxUnreadPages = 1;
  let includeDeleted = false;
  let unreadQueryFailed = false;
  let afterId: string | null = null;
  let unreadPages = 0;
  while (unreadThreadIds.length > 0 && unreadPages < maxUnreadPages) {
    unreadPages += 1;
    const unreads = () => {
      const query = media.from("messages").select("id, thread_id, sender_profile_id")
        .in("thread_id", unreadThreadIds).neq("sender_profile_id", working.id)
        .is("read_at", null).order("id").limit(batchSize);
      return afterId === null ? query : query.gt("id", afterId);
    };
    let result = await (includeDeleted ? unreads() : unreads().is("deleted_at", null));
    if (isMissingColumnError(result.error, "deleted_at")) {
      includeDeleted = true;
      result = await unreads();
    }
    if (result.error) {
      unreadQueryFailed = true;
      break;
    }
    const page = result.data ?? [];
    for (const [id, count] of incomingUnread(page, ids)) {
      unreadMap.set(id, (unreadMap.get(id) ?? 0) + count);
    }
    if (page.length < batchSize) break;
    afterId = String(page[page.length - 1].id);
  }
  // Only legacy/failed message queries need notices as a fallback. A deleted
  // or already-read message can still have an old unread notice.
  if (unreadQueryFailed) {
    const allowed = new Set(unreadThreadIds);
    for (const note of chatNotes ?? []) {
      const threadId = String(note.href ?? "").match(/^\/app\/chat\/([^/]+)$/)?.[1];
      if (threadId && allowed.has(threadId) && !unreadMap.has(threadId)) unreadMap.set(threadId, 1);
    }
  }
  const accepted = new Set(otherIds.filter((id) => hasAcceptedInterest(interestResult.data ?? [], working.id, id)));
  const photoMap = pickPrimaryPhotoMap(photoRows.filter((row) => {
    const profile = nameMap.get(row.profile_id);
    return inboxPhotoVisible({
      status: profile?.status, hideUntilAccept: profile?.hide_photo_until_accept,
      accepted: accepted.has(row.profile_id), blocked: blocked.has(row.profile_id),
    });
  }));
  const unavailable = Boolean(threadResult.error || interestResult.error || namesResult.error);
  return { ids, openThreads, nameMap, unreadMap, photoMap, blocked, staffBlocked, unavailable };
  } catch (error) {
    if (isNextNavigationError(error)) throw error;
    console.error("[inbox] chat list failed", error);
    return emptyChatLoad(true);
  }
});

/** Left column of the chat screen: every accepted conversation, newest first. */
export async function ChatSidebar({ activeId }: { activeId?: string; autoOpen?: boolean }) {
  const { ids, openThreads, nameMap, unreadMap, photoMap, blocked, staffBlocked, unavailable } = await loadChatData();
  void activeId;
  const threads = openThreads.map((thread) => {
    const other = ids.includes(thread.profile_a) ? thread.profile_b : thread.profile_a;
    const row = nameMap.get(other);
    const name = displayFirstName(row?.subject_full_name ?? "Match");
    const last = thread.messages[0];
    const readOnly = blocked.has(other) && !staffBlocked.has(other);
    return {
      id: thread.id,
      name,
      photo: publicMediaUrl(photoMap.get(other)),
      stamp: chatStamp(last?.created_at || thread.created_at),
      preview: previewText(last && chatBodyLine(last.body, last.deleted_at)),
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
      {threads.length ? <ChatThreadList threads={threads} /> : (
        <p className="wa-empty" role={unavailable ? "status" : undefined}>
          {unavailable ? "Couldn’t load your chats. Try refreshing." : "No accepted chats yet."}
        </p>
      )}
    </aside>
  );
}

export function ChatSidebarSkeleton() {
  return (
    <aside className="wc-side is-opening" aria-busy="true" aria-label="Opening chats">
      <header className="wc-side-head">
        <div>
          <p className="wc-loading-label">Inbox</p>
          <h1>Chats</h1>
        </div>
        <span className="wc-loading-status">
          <i aria-hidden />
          Opening…
        </span>
      </header>
      <div className="wc-skel" role="status">
        <p className="wc-skel-copy">Preparing your conversations…</p>
        {Array.from({ length: 4 }, (_, i) => (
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