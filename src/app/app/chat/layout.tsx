import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ProfileFinishBanner } from "@/components/profile-finish-banner";
import { ChatSidebar, ChatSidebarSkeleton } from "@/app/app/chat/chat-sidebar";
import { ChatFrame } from "@/app/app/chat/chat-thread-list";
import { InboxOpeningShell } from "@/app/app/chat/inbox-opening-shell";
import { InboxSwitcher, InboxSwitcherNav } from "@/components/inbox-switcher";
import { InnerShell as PageShell } from "@/components/chrome-layout";
import { ensureAppUser, getAuth } from "@/lib/auth/session";
import { isStaffRole } from "@/lib/desk/access";
import { listingLockAccessCopy, listingLockKind } from "@/lib/profile/visibility";
import { resolveWorkingProfile } from "@/lib/profile/working-profile";
import { btnPrimary } from "@/lib/ui/classes";
import "@/app/app/chat/salon-chat.css";

export default function ChatLayout({ children }: { children: React.ReactNode }) {
  return (
    <PageShell bleed>
      <div className="inbox-unified is-chat-surface">
        {/* Switcher paints immediately; auth + threads stream under it. */}
        <Suspense fallback={<InboxSwitcherNav active="chats" />}>
          <InboxSwitcher active="chats" />
        </Suspense>
        <Suspense fallback={<InboxOpeningShell hideSwitcher />}>
          <ChatLayoutReady>{children}</ChatLayoutReady>
        </Suspense>
      </div>
    </PageShell>
  );
}

async function ChatLayoutReady({ children }: { children: React.ReactNode }) {
  const { supabase, user } = await getAuth();
  if (!supabase || !user) redirect("/login?next=/app/chat");
  const me = await ensureAppUser(supabase, user);
  if (!me) redirect("/login?error=account");
  if (isStaffRole(me.role)) redirect("/");

  const working = await resolveWorkingProfile(supabase, me);
  if (!working.ok) {
    if (working.reason === "none") redirect("/app/profiles/new");
    if (working.reason === "pick") redirect("/?pick=1");
    return (
      <section className="wc-welcome" aria-label="Inbox unavailable" role="alert">
        <div>
          <h2>Couldn’t open Inbox</h2>
          <p>Please try again in a moment. Your conversations are safe.</p>
          <p>
            <Link href="/app/chat" className={btnPrimary}>
              Try again
            </Link>
          </p>
        </div>
      </section>
    );
  }

  const workingStatus = working.listed.find((row) => row.id === working.id)?.status;
  const lockKind = listingLockKind(workingStatus);
  const lockCopy = lockKind ? listingLockAccessCopy(lockKind) : null;

  return (
    <>
      <Suspense fallback={null}>
        <ProfileFinishBanner />
      </Suspense>
      {lockCopy ? (
        <p className="browse-flash" role="status">
          {lockCopy.inbox}{" "}
          <Link href={lockKind === "closed" ? "/app/help?tab=help" : "/app"}>
            {lockKind === "closed" ? "Help & support" : "Close"}
          </Link>
        </p>
      ) : null}
      <ChatFrame>
        <Suspense fallback={<ChatSidebarSkeleton />}>
          <ChatSidebar />
        </Suspense>
        {children}
      </ChatFrame>
    </>
  );
}
