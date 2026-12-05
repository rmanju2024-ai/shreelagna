import type { Metadata } from "next";
import { Suspense } from "react";
import { BackToAccount } from "@/components/back-to-account";
import { InnerShell as PageShell } from "@/components/chrome-layout";
import { PageHero } from "@/components/page-hero";
import { ensureAppUser, getAuth } from "@/lib/auth/session";
import { isStaffRole } from "@/lib/desk/access";
import { loadMemberSupportRequests } from "@/lib/desk/member-requests";
import { AboutHelpTabs } from "./tabs";

export const metadata: Metadata = {
  title: "About & Help",
  description: "Marriage Connect.in — and how to reach staff.",
};

export default async function AboutPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string | string[] }>;
}) {
  const [{ supabase, user }, { tab }] = await Promise.all([getAuth(), searchParams]);
  const me = supabase && user ? await ensureAppUser(supabase, user) : null;
  const desk = isStaffRole(me?.role);
  const activeTab = Array.isArray(tab) ? tab[0] : tab;
  const requests = user && supabase && !desk
    ? await loadMemberSupportRequests(supabase, activeTab === "requests").catch(() => null)
    : [];

  return (
    <PageShell>
      {user && !desk && (activeTab === "help" || activeTab === "requests" || activeTab === "faq")
        ? <BackToAccount />
        : null}
      <div className="sx-stage public-stage">
        <PageHero
          kicker="MarriageConnect"
          title="About &amp; Help"
          motto={false}
        />
        {/* Suspense required because AboutHelpTabs uses useSearchParams() */}
        <Suspense>
          <AboutHelpTabs
            user={!!user}
            desk={desk}
            requests={requests ?? []}
            requestsError={requests === null}
          />
        </Suspense>
      </div>
    </PageShell>
  );
}
