import { Suspense } from "react";
import { redirectHouseFromMemberSurface } from "@/lib/profile/member-surface";
import { ProfileFinishBanner } from "@/components/profile-finish-banner";
import { ChatSidebar, ChatSidebarSkeleton } from "@/app/app/chat/chat-sidebar";
import { ChatFrame } from "@/app/app/chat/chat-thread-list";
import { InboxSwitcher, InboxSwitcherNav } from "@/components/inbox-switcher";
import { InnerShell as PageShell } from "@/components/chrome-layout";
import "@/app/app/chat/salon-chat.css";

export default async function ChatLayout({ children }: { children: React.ReactNode }) {
  await redirectHouseFromMemberSurface();
  return (
    <PageShell>
      <div className="inbox-unified">
        <Suspense fallback={<InboxSwitcherNav active="chats" />}>
          <InboxSwitcher active="chats" />
        </Suspense>
        <Suspense fallback={null}>
          <ProfileFinishBanner />
        </Suspense>
        <ChatFrame>
          <Suspense fallback={<ChatSidebarSkeleton />}>
            <ChatSidebar />
          </Suspense>
          {children}
        </ChatFrame>
      </div>
    </PageShell>
  );
}
