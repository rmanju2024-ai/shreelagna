import { InboxSwitcherNav } from "@/components/inbox-switcher";
import { InnerShell as PageShell } from "@/components/chrome-layout";

/** Match the live Interests shell so Chats → Interests does not jump layout. */
export default function Loading() {
  return (
    <PageShell bleed>
      <div className="inbox-unified">
        <InboxSwitcherNav active="likes" />
        <div className="sx-stage">
          <h1 className="sr-only">Interests</h1>
          <div className="sx-feed" aria-busy="true" aria-label="Loading interests">
            <div className="sx-empty is-compact">
              <h3>Loading interests…</h3>
            </div>
          </div>
        </div>
      </div>
    </PageShell>
  );
}
