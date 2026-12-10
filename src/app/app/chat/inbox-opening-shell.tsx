import { ChatSidebarSkeleton } from "@/app/app/chat/chat-sidebar";
import { ChatFrame } from "@/app/app/chat/chat-thread-list";
import Loading from "@/app/app/chat/loading";
import { InboxSwitcherNav } from "@/components/inbox-switcher";

export function InboxOpeningShell({ hideSwitcher = false }: { hideSwitcher?: boolean } = {}) {
  return (
    <>
      {hideSwitcher ? null : <InboxSwitcherNav active="chats" />}
      <ChatFrame>
        <ChatSidebarSkeleton />
        <Loading />
      </ChatFrame>
    </>
  );
}
