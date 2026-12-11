import { InboxSwitcherNav } from "@/components/inbox-switcher";
import { InnerShell as PageShell } from "@/components/chrome-layout";

/** Shown at once when Alerts is tapped: the right tab is already highlighted, with a plain "Loading". */
export default function Loading() {
  return (
    <PageShell bleed>
      <div className="inbox-unified is-alerts">
        <InboxSwitcherNav active="alerts" />
        <section className="inbox-alerts-panel" aria-busy="true" aria-live="polite">
          <div className="app-route-loading-card" />
          <div className="app-route-loading-card" />
          <div className="app-route-loading-card" />
        </section>
      </div>
    </PageShell>
  );
}
