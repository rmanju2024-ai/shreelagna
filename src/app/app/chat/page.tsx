import Link from "next/link";
import { redirect } from "next/navigation";
import { ChatIcon } from "@/components/chat-icon";
import { openChatCount, threadIdWith } from "@/app/app/chat/chat-sidebar";
import { LiveRefresh } from "@/components/live-refresh";
import { ensureAppUser, getAuth } from "@/lib/auth/session";
import { isMarriageFixed, marriageFixedAccessCopy } from "@/lib/profile/visibility";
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
  const married = isMarriageFixed(working.listed.find((row) => row.id === working.id)?.status);
  const marriedCopy = marriageFixedAccessCopy();
  // Share the sidebar cache so this pane does not flash “pick a match” for 10s while chats load.
  const count = await openChatCount();
  if (married) {
    return (
      <>
        <LiveRefresh table="messages" />
        <section className="wc-welcome" aria-label={marriedCopy.title}>
          <div>
            <ChatIcon />
            <h2>{marriedCopy.title}</h2>
            <p>{count ? marriedCopy.chatWelcome : marriedCopy.inbox}</p>
            <p>
              <Link href="/app" className={btnPrimary}>
                Back to Home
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
