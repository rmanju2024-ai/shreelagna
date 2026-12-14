import { Suspense } from "react";
import { BackToAccount } from "@/components/back-to-account";
import { InnerShell as PageShell } from "@/components/chrome-layout";
import { AboutHelpTabs } from "@/app/about/tabs";
import { ensureAppUser, getAuth } from "@/lib/auth/session";
import { isStaffRole } from "@/lib/desk/access";
import { loadMemberSupportRequests } from "@/lib/desk/member-requests";
import { loadTicketContactDefaults } from "@/lib/desk/ticket-contact";
import { redirect } from "next/navigation";

export default async function MemberHelpPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string | string[]; topic?: string | string[] }>;
}) {
  const [{ supabase, user }, params] = await Promise.all([getAuth(), searchParams]);
  if (!supabase || !user) {
    const tab = Array.isArray(params.tab) ? params.tab[0] : params.tab;
    const topic = Array.isArray(params.topic) ? params.topic[0] : params.topic;
    const next = new URLSearchParams();
    if (tab) next.set("tab", tab);
    if (topic) next.set("topic", topic);
    redirect(`/login?next=${encodeURIComponent(`/app/help${next.size ? `?${next}` : ""}`)}`);
  }
  const me = await ensureAppUser(supabase, user);
  if (!me) redirect("/login?error=account");
  const desk = isStaffRole(me.role);
  const activeTab = Array.isArray(params.tab) ? params.tab[0] : params.tab;
  const [requests, contactDefaults] = await Promise.all([
    desk ? Promise.resolve([]) : loadMemberSupportRequests(supabase, activeTab === "requests").catch(() => null),
    desk ? Promise.resolve(null) : loadTicketContactDefaults(supabase, user, me).catch(() => null),
  ]);

  return (
    <PageShell>
      <BackToAccount />
      <div className="sx-stage">
        <Suspense fallback={null}>
          <AboutHelpTabs
            user
            desk={desk}
            basePath="/app/help"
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
