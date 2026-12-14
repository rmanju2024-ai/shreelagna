import type { Metadata } from "next";
import { Suspense } from "react";
import { BackLink } from "@/components/back-link";
import { InnerShell as PageShell } from "@/components/chrome-layout";
import { PageHero } from "@/components/page-hero";
import { ensureAppUser, getAuth } from "@/lib/auth/session";
import { isStaffRole } from "@/lib/desk/access";
import { loadMemberSupportRequests } from "@/lib/desk/member-requests";
import { loadTicketContactDefaults } from "@/lib/desk/ticket-contact";
import { btnClose } from "@/lib/ui/classes";
import { redirect } from "next/navigation";
import { AboutHelpTabs } from "./tabs";

export const metadata: Metadata = {
  title: "About & Help",
  description: "Marriage Connect.in — and how to reach staff.",
};

function AboutTabsFallback() {
  return (
    <div className="about-tabs-bar" role="tablist" aria-busy="true" aria-label="About and help sections">
      <span className="about-tab-btn" aria-hidden>
        About
      </span>
      <span className="about-tab-btn" aria-hidden>
        Help
      </span>
      <span className="about-tab-btn" aria-hidden>
        FAQs
      </span>
    </div>
  );
}

export default async function AboutPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string | string[]; topic?: string | string[] }>;
}) {
  const [{ supabase, user }, params] = await Promise.all([getAuth(), searchParams]);
  const me = supabase && user ? await ensureAppUser(supabase, user) : null;
  const desk = isStaffRole(me?.role);
  const tab = params.tab;
  const activeTab = Array.isArray(tab) ? tab[0] : tab;
  if (me && !desk) {
    const next = new URLSearchParams();
    if (activeTab) next.set("tab", activeTab);
    const topic = Array.isArray(params.topic) ? params.topic[0] : params.topic;
    if (topic) next.set("topic", topic);
    redirect(`/app/help${next.size ? `?${next.toString()}` : ""}`);
  }
  const [requests, contactDefaults] = await Promise.all([
    user && supabase && !desk
      ? loadMemberSupportRequests(supabase, activeTab === "requests").catch(() => null)
      : Promise.resolve([] as NonNullable<Awaited<ReturnType<typeof loadMemberSupportRequests>>>),
    user && supabase && me && !desk
      ? loadTicketContactDefaults(supabase, user, me).catch(() => null)
      : Promise.resolve(null),
  ]);

  return (
    <PageShell>
      {user && !desk ? (
        <nav className="back-to-account" aria-label="Close">
          <BackLink fallback="/app/account" preferFallback className={btnClose}>
            Close
          </BackLink>
        </nav>
      ) : null}
      <div className="sx-stage public-stage">
        <PageHero kicker="MarriageConnect" title="About &amp; Help" motto={false} />
        <Suspense fallback={<AboutTabsFallback />}>
          <AboutHelpTabs
            user={!!user}
            desk={desk}
            requests={requests ?? []}
            requestsError={requests === null}
            contactDefaults={contactDefaults
              ? { name: contactDefaults.contactName, email: contactDefaults.email }
              : undefined}
            profileLabel={contactDefaults?.profileLabel ?? null}
          />
        </Suspense>
      </div>
    </PageShell>
  );
}
