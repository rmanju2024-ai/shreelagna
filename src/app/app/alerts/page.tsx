import { AlertsFeed } from "@/app/app/alerts/alerts-feed";
import { redirectHouseFromMemberSurface } from "@/lib/profile/member-surface";
import { InboxSwitcher } from "@/components/inbox-switcher";
import { InnerShell as PageShell } from "@/components/chrome-layout";

export default async function AlertsPage() {
  await redirectHouseFromMemberSurface();
  return (
    <PageShell>
      <div className="inbox-unified is-alerts">
        <InboxSwitcher active="alerts" />
        <section className="inbox-alerts-panel" aria-label="Alerts">
          <AlertsFeed />
        </section>
      </div>
    </PageShell>
  );
}
