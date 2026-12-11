import Link from "next/link";
import { LiveRefresh } from "@/components/live-refresh";
import { ThreadView } from "@/app/app/chat/[id]/thread-view";
import { ensureAppUser, getAuth } from "@/lib/auth/session";
import { publicMediaUrl } from "@/lib/match/inbox-card";
import { isOnlineNow } from "@/lib/profile/last-seen";
import { isMissingColumnError } from "@/lib/profile/db-errors";
import { inboxPhotoVisible } from "@/lib/match/photo-privacy";
import { chatPresenceLine } from "@/lib/match/salon-thread";
import { hasAcceptedInterest, pairCanChat } from "@/lib/match/interest-status";
import { loadMembership } from "@/lib/membership/load";
import { displayFirstName } from "@/lib/profile/options";
import { profileOpenHref } from "@/lib/ui/dismiss";
import {
  canSearchFamilies,
  isListedProfileStatus,
  listingLockAccessCopy,
  listingLockKind,
  matchingToolsLocked,
} from "@/lib/profile/visibility";
import { loadBlockedProfileIds, loadStaffBlockedProfileIds } from "@/lib/safety/blocked";
import { safetyChatFrozenBanner, safetyMatchHeldBanner } from "@/lib/safety/outcome-copy";
import { requireWorkingProfile } from "@/lib/profile/working-profile";
import { chatThreadLoadFate } from "@/lib/match/chat-thread-load";
import { markOpenChatSeen } from "@/lib/notices/unread-badge";
import { createServiceClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

function retryChatLoad(): never {
  throw new Error("Couldn't open this chat just now. Try again.");
}

export default async function ChatThreadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await getAuth();
  if (!supabase || !user) redirect(`/login?next=/app/chat/${id}`);
  const me = await ensureAppUser(supabase, user);
  if (!me) redirect("/login?error=account");
  const working = await requireWorkingProfile(supabase, me);

  const { data: thread, error: threadError } = await supabase
    .from("threads")
    .select("id, profile_a, profile_b, frozen")
    .eq("id", id)
    .maybeSingle();
  if (threadError) retryChatLoad();
  if (!thread) redirect("/app/chat");

  const db = createServiceClient() ?? supabase;
  const { data: mineRows, error: mineError } = await db
    .from("profiles")
    .select("id, status")
    .eq("created_by", me.id)
    .in("id", [thread.profile_a, thread.profile_b]);
  if (mineError) retryChatLoad();
  const mine = mineRows?.find((row) => row.id === working.id) ?? null;
  const held = mine?.status === "on_hold";
  const inReview = mine?.status === "pending_review";
  const lockKind = listingLockKind(mine?.status);
  const matchingLocked = matchingToolsLocked(mine?.status);
  // In-review owners may still read earlier chats; outbound send stays locked via canSearchFamilies.
  const mineOk = Boolean(mine && (canSearchFamilies(mine.status) || held || inReview || matchingLocked));
  if (!mine || !mineOk) redirect("/app/chat");
  const lockCopy = lockKind ? listingLockAccessCopy(lockKind) : null;

  const otherId = mine.id === thread.profile_a ? thread.profile_b : thread.profile_a;
  const openedAt = new Date().toISOString();
  const [interestsResult, myAccess, otherResult, messageResult, { data: photos }, blocked, staffBlocked] =
    await Promise.all([
      supabase
        .from("interests")
        .select("from_profile_id, to_profile_id, status, created_at")
        .or(
          `and(from_profile_id.eq.${mine.id},to_profile_id.eq.${otherId}),and(from_profile_id.eq.${otherId},to_profile_id.eq.${mine.id})`,
        )
        .limit(8),
      loadMembership(db, me, { id: mine.id }),
      (async () => {
        const columns = "id, subject_full_name, status, last_seen_at, hide_last_seen";
        const result = await supabase.from("profiles").select(`${columns}, hide_photo_until_accept`).eq("id", otherId).maybeSingle();
        if (!isMissingColumnError(result.error, "hide_photo_until_accept")) return result;
        const legacy = await supabase.from("profiles").select(columns).eq("id", otherId).maybeSingle();
        return { ...legacy, data: legacy.data && { ...legacy.data, hide_photo_until_accept: null } };
      })(),
      supabase
        .from("messages")
        .select("id, sender_profile_id, body, created_at, read_at, edited_at, deleted_at")
        .eq("thread_id", id)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(100)
        .then((first) =>
          isMissingColumnError(first.error, "deleted_at") || isMissingColumnError(first.error, "edited_at")
            ? supabase
                .from("messages")
                .select("id, sender_profile_id, body, created_at, read_at")
                .eq("thread_id", id)
                .order("created_at", { ascending: false })
                .order("id", { ascending: false })
                .limit(100)
            : first,
        ),
      db
        .from("media")
        .select("storage_path, is_primary")
        .eq("profile_id", otherId)
        .eq("kind", "photo")
        .eq("status", "approved")
        .order("created_at"),
      loadBlockedProfileIds(db, [mine.id]),
      loadStaffBlockedProfileIds(db, [mine.id]),
    ]);
  const interestRows = interestsResult.data;
  const other = otherResult.data;
  const staffHold = staffBlocked.has(otherId);
  const readOnlyBlock =
    (blocked.has(otherId) && !staffHold) || Boolean(held) || Boolean(inReview) || matchingLocked;
  const canChat = pairCanChat(interestRows ?? [], mine.id, otherId);
  const acceptedPair = hasAcceptedInterest(interestRows ?? [], mine.id, otherId);
  const chatLive = myAccess.live || acceptedPair;
  const otherOpen = Boolean(
    other && (isListedProfileStatus(other.status) || readOnlyBlock),
  );
  const fate = chatThreadLoadFate({
    interestError: interestsResult.error,
    otherError: otherResult.error,
    thread,
    mineOk: true,
    canChat,
    otherOpen,
  });
  if (fate === "retry") retryChatLoad();
  if (fate === "gone") redirect("/app/chat");
  const updatedRead = !readOnlyBlock && !messageResult.error
    ? await markOpenChatSeen(mine.id, me.id, id, openedAt) : false;
  // Same first-name privacy as the sidebar — accepted chat never needs the full legal name.
  const name = displayFirstName(other?.subject_full_name ?? "Match");
  const cover = (photos ?? []).find((row) => row.is_primary) ?? photos?.[0];
  const photo = inboxPhotoVisible({
    status: other?.status, hideUntilAccept: other?.hide_photo_until_accept,
    accepted: acceptedPair, blocked: blocked.has(otherId),
  }) ? publicMediaUrl(cover?.storage_path) : null;
  const quiet = staffHold || Boolean(thread.frozen);
  const online = quiet || other?.hide_last_seen ? false : isOnlineNow(other?.last_seen_at);
  const presence = quiet || other?.hide_last_seen ? "" : chatPresenceLine(online, other?.last_seen_at ?? null);
  return (
    <>
      <LiveRefresh
        table="messages"
        filter={`thread_id=eq.${id}`}
        interval={6000}
        debounceMs={800}
        refreshAfterRead={updatedRead}
      />
      <ThreadView
        key={id}
        threadId={id}
        myProfileId={mine.id}
        peerName={name}
        peerPhoto={photo}
        peerHref={staffHold || matchingLocked ? null : profileOpenHref(otherId, "chat")}
        presence={presence}
        online={online}
        needPlan={!thread.frozen && !staffHold && !chatLive}
        planLapsed={myAccess.lapsed && !acceptedPair}
        messages={[...(messageResult.data ?? [])].reverse().map((msg) => {
          const row = msg as typeof msg & { edited_at?: string | null; deleted_at?: string | null };
          return {
            id: String(row.id),
            sender_profile_id: row.sender_profile_id,
            body: row.deleted_at ? "" : row.body,
            created_at: row.created_at,
            read_at: row.read_at,
            edited_at: typeof row.edited_at === "string" ? row.edited_at : null,
            deleted_at: typeof row.deleted_at === "string" ? row.deleted_at : null,
          };
        })}
        canSend={!messageResult.error && !thread.frozen && !staffHold && chatLive && !readOnlyBlock}
        messagesUnavailable={Boolean(messageResult.error)}
        canDeleteThread
        readOnly={readOnlyBlock}
        readOnlyNote={
          lockCopy
            ? lockCopy.chatClosed
            : held
              ? "Your profile is on hold. Messaging opens again after staff review."
              : inReview
                ? "Your profile is in review. New messages open again after staff mark it live."
                : blocked.has(otherId) && !staffHold
                  ? "This chat is read only."
                  : undefined
        }
        frozen={Boolean(thread.frozen) || staffHold}
        closedNote={
          lockCopy ? (
            <p className="salon-closed">{lockCopy.chatClosed}</p>
          ) : held ? (
            <p className="salon-closed">Your profile is on hold. You can still read this chat; sending opens again after staff review.</p>
          ) : inReview ? (
            <p className="salon-closed">Your profile is in review. You can still read this chat; sending opens again after staff mark it live.</p>
          ) : thread.frozen ? (
            <p className="salon-closed">{safetyChatFrozenBanner()}</p>
          ) : staffHold ? (
            <p className="salon-closed">{safetyMatchHeldBanner()}</p>
          ) : readOnlyBlock ? (
            <p className="salon-closed">This chat is read only. One of you has blocked the other. You can still read it, or delete the whole chat.</p>
          ) : !chatLive ? (
            <p className="salon-closed">
              A live plan is needed to keep chatting. <Link href="/app/plans">Open plans</Link>
            </p>
          ) : null
        }
      />
    </>
  );
}
