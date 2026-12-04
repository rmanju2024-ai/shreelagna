import type { Metadata } from "next";
import { Suspense } from "react";
import { InnerShell as PageShell } from "@/components/chrome-layout";
import { PageHero } from "@/components/page-hero";
import { ensureAppUser, getAuth } from "@/lib/auth/session";
import { isStaffRole } from "@/lib/desk/access";
import { deskPage, deskRange } from "@/lib/desk/pager";
import { loadMemberSupportRequests } from "@/lib/desk/member-requests";
import { staffOptionLabel } from "@/lib/desk/staff-options";
import { createServiceClient } from "@/lib/supabase/server";
import { AboutHelpTabs } from "./tabs";

export const metadata: Metadata = {
  title: "About & Help",
  description: "Marriage Connect.in — and how to reach staff.",
};

export default async function AboutPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; status?: string; page?: string }>;
}) {
  const [{ supabase, user }, query] = await Promise.all([getAuth(), searchParams]);
  const { tab } = query;
  const db = createServiceClient() ?? supabase;
  const me = supabase && user ? await ensureAppUser(supabase, user) : null;
  const desk = isStaffRole(me?.role);
  const status = ["new", "in_progress", "on_hold", "done", "all"].includes(String(query.status))
    ? String(query.status)
    : "new";
  const ticketPage = deskPage(query.page);
  const { from, to } = deskRange(ticketPage);
  let ticketCount = 0;
  let requests =
    tab === "requests" && user && db && !desk ? await loadMemberSupportRequests(db, user).catch(() => []) : [];
  if (tab === "requests" && desk && db) {
    let ticketQuery = db
      .from("tickets")
      .select("id, created_at, enquiry_type, message, status, resolution, assigned_to", { count: "exact" })
      .order("created_at", { ascending: true })
      .range(from, to);
    if (status === "new") ticketQuery = ticketQuery.or("status.eq.new,status.is.null");
    else if (status !== "all") ticketQuery = ticketQuery.eq("status", status);
    const { data, count } = await ticketQuery;
    ticketCount = count ?? (data ?? []).length;
    const roster = await db.from("app_users").select("id, display_name, email").in("role", ["service", "admin"]);
    const names = new Map(
      ((roster.data ?? []) as { id: string; display_name?: string | null; email?: string | null }[]).map((row) => [
        row.id,
        staffOptionLabel(row),
      ]),
    );
    requests = ((data ?? []) as typeof requests).map((row) => ({
      ...row,
      handler: row.assigned_to ? names.get(String(row.assigned_to)) || "Staff" : null,
    }));
  }

  return (
    <PageShell>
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
            meId={me?.id ?? null}
            status={status}
            requests={requests}
            requestsLoaded={tab === "requests"}
          />
        </Suspense>
      </div>
    </PageShell>
  );
}
