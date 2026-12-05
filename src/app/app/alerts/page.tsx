import { Suspense } from "react";
import { AlertsFeed } from "@/app/app/alerts/alerts-feed";
import { ProfileFinishBanner } from "@/components/profile-finish-banner";
import { redirectHouseFromMemberSurface } from "@/lib/profile/member-surface";
import { InboxSwitcher, InboxSwitcherNav } from "@/components/inbox-switcher";
import { InnerShell as PageShell } from "@/components/chrome-layout";

export default async function AlertsPage() {
  await redirectHouseFromMemberSurface();
  return (
    <PageShell>
      <div className="inbox-unified is-alerts">
        <Suspense fallback={<InboxSwitcherNav active="alerts" />}>
          <InboxSwitcher active="alerts" />
        </Suspense>
        <Suspense fallback={null}>
          <ProfileFinishBanner />
        </Suspense>
        <section className="inbox-alerts-panel" aria-label="Alerts">
          <Suspense fallback={<p className="sx-empty is-compact" aria-busy="true">Loading alerts…</p>}>
            <AlertsFeed />
          </Suspense>
        </section>
      </div>
    </PageShell>
  );
}
