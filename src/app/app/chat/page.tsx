import Link from "next/link";
import { redirect } from "next/navigation";
import { ChatIcon } from "@/components/chat-icon";
import { openChatCount, threadIdWith } from "@/app/app/chat/chat-sidebar";
import { LiveRefresh } from "@/components/live-refresh";
import { ensureAppUser, getAuth } from "@/lib/auth/session";
import { ownerChatSendLock } from "@/lib/match/chat-send-lock";
import { listingLockAccessCopy, listingLockKind, workingProfileStatus } from "@/lib/profile/visibility";
import { resolveWorkingProfile } from "@/lib/profile/working-profile";
import { btnClose, btnPrimary } from "@/lib/ui/classes";

export default async function ChatListPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; with?: string }>;
}) {
  const { tab, with: withId } = await searchParams;
  if (tab === "alerts") redirect("/app/alerts");
  if (withId) {
    const match = await threadIdWith(withId);
    if (match) redirect(`/app/chat/${match}`);
  }

  const { supabase, user } = await getAuth();
  if (!supabase || !user) redirect("/login?next=/app/chat");
  const me = await ensureAppUser(supabase, user);
  if (!me) redirect("/login?error=account");
  const working = await resolveWorkingProfile(supabase, me);
  const status = working.ok ? workingProfileStatus(working) : null;
  const lockKind = working.ok ? listingLockKind(status) : null;
  const lockCopy = lockKind ? listingLockAccessCopy(lockKind) : null;
  const sendLock = ownerChatSendLock(status);

  const count = await openChatCount();
  if (lockCopy) {
    return (
      <>
        <LiveRefresh table="messages" debounceMs={1200} />
        <section className="wc-welcome" aria-label={lockCopy.title}>
          <div>
            <ChatIcon />
            <h2>{lockCopy.title}</h2>
            <p>{count ? lockCopy.chatWelcome : lockCopy.inbox}</p>
            <p>
              <Link href={lockKind === "closed" ? "/app/help?tab=help" : "/app"} className={lockKind === "closed" ? btnPrimary : btnClose}>
                {lockKind === "closed" ? "Help & support" : "Close"}
              </Link>
            </p>
          </div>
        </section>
      </>
    );
  }
  return (
    <>
      <LiveRefresh table="messages" debounceMs={1200} />
      {sendLock ? (
        <aside className={`salon-send-lock is-${sendLock.kind} is-inbox`} role="status" aria-live="polite">
          <strong>{sendLock.title}</strong>
          <p>{sendLock.body}</p>
        </aside>
      ) : null}
      <section className="wc-welcome" aria-label={count ? "No chat selected" : "No chats yet"}>
        <div>
          <ChatIcon />
          <h2>{count ? "Your conversations" : "No chats yet"}</h2>
          <p>
            {count
              ? sendLock
                ? "You can open earlier chats to read them. Sending stays closed until your profile is live again."
                : "Pick a match on the left to start chatting."
              : "Accepted interests open a chat here. Send interest from Discover to begin."}
          </p>
        </div>
      </section>
    </>
  );
}
