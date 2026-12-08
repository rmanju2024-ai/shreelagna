import { redirect } from "next/navigation";
import { ChatIcon } from "@/components/chat-icon";
import { openChatCount, threadIdWith } from "@/app/app/chat/chat-sidebar";
import { LiveRefresh } from "@/components/live-refresh";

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
  // Share the sidebar cache so this pane does not flash “pick a match” for 10s while chats load.
  const count = await openChatCount();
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
