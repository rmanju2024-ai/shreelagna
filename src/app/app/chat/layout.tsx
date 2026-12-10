import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { redirectHouseFromMemberSurface } from "@/lib/profile/member-surface";
import { ProfileFinishBanner } from "@/components/profile-finish-banner";
import { ChatSidebar, ChatSidebarSkeleton } from "@/app/app/chat/chat-sidebar";
import { ChatFrame } from "@/app/app/chat/chat-thread-list";
import { InboxSwitcher, InboxSwitcherNav } from "@/components/inbox-switcher";
import { InnerShell as PageShell } from "@/components/chrome-layout";
import { ensureAppUser, getAuth } from "@/lib/auth/session";
import { listingLockAccessCopy, listingLockKind } from "@/lib/profile/visibility";
import { resolveWorkingProfile } from "@/lib/profile/working-profile";
import { btnPrimary } from "@/lib/ui/classes";
import "@/app/app/chat/salon-chat.css";

/**
 * Auth + working profile are resolved here (outside Suspense) so redirects and
 * DB blips never become the global “Something fluttered off” butterfly page.
 */
export default async function ChatLayout({ children }: { children: React.ReactNode }) {
  await redirectHouseFromMemberSurface();
  const { supabase, user } = await getAuth();
  if (!supabase || !user) redirect("/login?next=/app/chat");
  const me = await ensureAppUser(supabase, user);
  if (!me) redirect("/login?error=account");

  const working = await resolveWorkingProfile(supabase, me);
  if (!working.ok) {
    if (working.reason === "none") redirect("/app/profiles/new");
    if (working.reason === "pick") redirect("/?pick=1");
    return (
      <PageShell bleed>
        <div className="inbox-unified is-chat-surface">
          <InboxSwitcherNav active="chats" />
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
        </div>
      </PageShell>
    );
  }

  const workingStatus = working.listed.find((row) => row.id === working.id)?.status;
  const lockKind = listingLockKind(workingStatus);
  const lockCopy = lockKind ? listingLockAccessCopy(lockKind) : null;

  return (
    <PageShell bleed>
      <div className="inbox-unified is-chat-surface">
        <Suspense fallback={<InboxSwitcherNav active="chats" />}>
          <InboxSwitcher active="chats" />
        </Suspense>
        <Suspense fallback={null}>
          <ProfileFinishBanner />
        </Suspense>
        {lockCopy ? (
          <p className="browse-flash" role="status">
            {lockCopy.inbox}{" "}
            <Link href={lockKind === "closed" ? "/about?tab=help" : "/app"}>
              {lockKind === "closed" ? "Help & support" : "Back to Home"}
            </Link>
          </p>
        ) : null}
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
