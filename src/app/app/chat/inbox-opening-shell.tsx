import { ChatSidebarSkeleton } from "@/app/app/chat/chat-sidebar";
import { ChatFrame } from "@/app/app/chat/chat-thread-list";
import Loading from "@/app/app/chat/loading";
import { InboxSwitcherNav } from "@/components/inbox-switcher";

export function InboxOpeningShell() {
  return (
    <>
      <InboxSwitcherNav active="chats" />
      <ChatFrame>
        <ChatSidebarSkeleton />
        <Loading />
      </ChatFrame>
    </>
  );
}
