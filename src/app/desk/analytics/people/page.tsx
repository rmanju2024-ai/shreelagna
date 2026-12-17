import { BreakdownCard } from "@/app/desk/analytics/breakdown-card";
import { requireDesk } from "@/lib/desk/access";
import { fetchAdminUserIds, profilesStaffCanList, staffAdminFilterFailed } from "@/lib/desk/admin-ids";
import { cachedPulseProfiles } from "@/lib/desk/cached";
import { peopleBreakdown } from "@/lib/desk/breakdown";
import { fetchPulseProfiles } from "@/lib/desk/pulse-profiles";
import { createServiceClient } from "@/lib/supabase/server";

type AllowedDesk = Extract<Awaited<ReturnType<typeof requireDesk>>, { allowed: true }>;

export default async function AnalyticsPeoplePage() {
  const desk = await requireDesk("/desk/analytics/people");
  if (!desk.allowed) return null;
  const view = await loadPeople(desk).catch((error) => {
    console.error("Desk analytics people failed", error);
    return null;
  });
  return view ?? <p className="desk-empty" role="status">Could not load people insights. Refresh to try again.</p>;
}

async function loadPeople(desk: AllowedDesk) {
  const db = createServiceClient() ?? desk.supabase;
  const profiles = await cachedPulseProfiles()
    .catch(() => fetchPulseProfiles(db))
    .catch(() => [] as Awaited<ReturnType<typeof fetchPulseProfiles>>);
  const adminIds = desk.admin ? new Set<string>() : await fetchAdminUserIds(db as never);
  if (staffAdminFilterFailed(adminIds, desk.admin)) {
    return <p className="desk-empty" role="status">Could not load people insights. Refresh to try again.</p>;
  }
  const filterIds = adminIds instanceof Set ? adminIds : new Set<string>();
  const people = peopleBreakdown(profilesStaffCanList(profiles, filterIds, desk.admin));

  return (
    <div className="desk-break-grid">
      <BreakdownCard title="Created by" rows={people.createdBy} />
      <BreakdownCard title="Age" rows={people.age} />
      <BreakdownCard title="Profession" rows={people.profession} />
      <BreakdownCard title="Married status" rows={people.marital} />
      <BreakdownCard title="Income" rows={people.income} />
      <BreakdownCard title="Education" rows={people.education} />
    </div>
  );
}
