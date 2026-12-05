import { InboxTab } from "@/components/inbox-tab";
import { ChatIcon } from "@/components/chat-icon";
import { getAuth, ensureAppUser } from "@/lib/auth/session";
import { unreadLabel } from "@/lib/match/chat-ui";
import { unreadNoticeBadge } from "@/lib/notices/unread-badge";

export type InboxTab = "chats" | "likes" | "alerts";

function TabIcon({ id }: { id: InboxTab }) {
  if (id === "chats") {
    return <ChatIcon />;
  }
  if (id === "likes") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 19.2s-6.4-3.9-6.4-8.1A3.5 3.5 0 0 1 12 8.6a3.5 3.5 0 0 1 6.4 2.5c0 4.2-6.4 8.1-6.4 8.1Z" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 4.2a5 5 0 0 0-5 5v2.4c0 .7-.2 1.3-.6 1.9L5.2 15.2A1 1 0 0 0 6 16.8h12a1 1 0 0 0 .8-1.6l-1.2-1.7c-.4-.6-.6-1.2-.6-1.9V9.2a5 5 0 0 0-5-5Z" />
      <path d="M10 18.2a2 2 0 0 0 4 0" />
    </svg>
  );
}

const TABS: { id: InboxTab; href: string; label: string; countKey: "chatUnread" | "likesPending" | "alertUnread" }[] = [
  { id: "chats", href: "/app/chat", label: "Chats", countKey: "chatUnread" },
  { id: "likes", href: "/app/interests", label: "Interests", countKey: "likesPending" },
  { id: "alerts", href: "/app/alerts", label: "Alerts", countKey: "alertUnread" },
];

function countText(id: InboxTab, count: number) {
  const noun = id === "chats" ? "unread conversation" : id === "likes" ? "pending interest" : "unread alert";
  return `, ${count} ${noun}${count === 1 ? "" : "s"}`;
}

export function InboxSwitcherNav({
  active,
  counts = { chatUnread: 0, alertUnread: 0, likesPending: 0 },
  hrefFor,
}: {
  active: InboxTab;
  counts?: { chatUnread: number; alertUnread: number; likesPending: number };
  hrefFor?: (id: InboxTab) => string;
}) {
  return (
    <div className="inbox-switcher-wrap">
      <nav className="inbox-switcher" aria-label="Inbox sections">
        {TABS.map((tab) => {
          const count = counts[tab.countKey];
          const mark = unreadLabel(count);
          const href = hrefFor ? hrefFor(tab.id) : tab.href;
          const selected = tab.id === active;
          return (
            <InboxTab key={tab.id} href={href} active={selected} samePathLinks={Boolean(hrefFor)}
              className={`is-${tab.id}${selected ? " is-on" : ""}`}>
              <TabIcon id={tab.id} />
              <span className="inbox-switcher-label">{tab.label}</span>
              {mark ? (
                <>
                  <b className="inbox-switcher-badge" aria-hidden="true">{mark}</b>
                  <span className="sr-only">{countText(tab.id, count)}</span>
                </>
              ) : null}
            </InboxTab>
          );
        })}
      </nav>
    </div>
  );
}

/** One place for the three parts of the Inbox: Chats, Interests and Alerts. */
export async function InboxSwitcher({ active }: { active: InboxTab }) {
  const { supabase, user } = await getAuth();
  const me = user && supabase ? await ensureAppUser(supabase, user) : null;
  const counts = me
    ? await unreadNoticeBadge(me.id).catch(() => ({ chatUnread: 0, alertUnread: 0, likesPending: 0 }))
    : { chatUnread: 0, alertUnread: 0, likesPending: 0 };
  return <InboxSwitcherNav active={active} counts={counts} />;
}
