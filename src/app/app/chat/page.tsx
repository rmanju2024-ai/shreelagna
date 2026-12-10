import Link from "next/link";
import { redirect } from "next/navigation";
import { ChatIcon } from "@/components/chat-icon";
import { openChatCount, threadIdWith } from "@/app/app/chat/chat-sidebar";
import { LiveRefresh } from "@/components/live-refresh";
import { ensureAppUser, getAuth } from "@/lib/auth/session";
import { listingLockAccessCopy, listingLockKind } from "@/lib/profile/visibility";
import { requireWorkingProfile } from "@/lib/profile/working-profile";
import { btnPrimary } from "@/lib/ui/classes";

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
  const working = await requireWorkingProfile(supabase, me);
  const lockKind = listingLockKind(working.listed.find((row) => row.id === working.id)?.status);
  const lockCopy = lockKind ? listingLockAccessCopy(lockKind) : null;
  // Share the sidebar cache so this pane does not flash “pick a match” for 10s while chats load.
  const count = await openChatCount();
  if (lockCopy) {
    return (
      <>
        <LiveRefresh table="messages" />
        <section className="wc-welcome" aria-label={lockCopy.title}>
          <div>
            <ChatIcon />
            <h2>{lockCopy.title}</h2>
            <p>{count ? lockCopy.chatWelcome : lockCopy.inbox}</p>
            <p>
              <Link href={lockKind === "closed" ? "/about?tab=help" : "/app"} className={btnPrimary}>
                {lockKind === "closed" ? "Help & support" : "Back to Home"}
              </Link>
            </p>
          </div>
        </section>
      </>
    );
  }
  return (
    <>
      <LiveRefresh table="messages" />
      <section className="wc-welcome" aria-label={count ? "No chat selected" : "No chats yet"}>
        <div>
          <ChatIcon />
          <h2>{count ? "Your conversations" : "No chats yet"}</h2>
          <p>
            {count
              ? "Pick a match on the left to start chatting."
              : "Accepted interests open a chat here. Send interest from Discover to begin."}
          </p>
        </div>
      </section>
    </>
  );
}
