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
        <ProfileFinishBanner />
        <section className="inbox-alerts-panel" aria-label="Alerts">
          <AlertsFeed />
        </section>
      </div>
    </PageShell>
  );
}
