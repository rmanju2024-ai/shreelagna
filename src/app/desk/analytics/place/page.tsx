import { BreakdownCard, Stat } from "@/app/desk/analytics/breakdown-card";
import { requireDesk } from "@/lib/desk/access";
import { fetchAdminUserIds, profilesStaffCanList, staffAdminFilterFailed } from "@/lib/desk/admin-ids";
import { cachedPulseProfiles } from "@/lib/desk/cached";
import { placeBreakdown } from "@/lib/desk/breakdown";
import { fetchPulseProfiles } from "@/lib/desk/pulse-profiles";
import { createServiceClient } from "@/lib/supabase/server";

type AllowedDesk = Extract<Awaited<ReturnType<typeof requireDesk>>, { allowed: true }>;

export default async function AnalyticsPlacePage() {
  const desk = await requireDesk("/desk/analytics/place");
  if (!desk.allowed) return null;
  const view = await loadPlace(desk).catch((error) => {
    console.error("Desk analytics place failed", error);
    return null;
  });
  return view ?? <p className="desk-empty" role="status">Could not load place insights. Refresh to try again.</p>;
}

async function loadPlace(desk: AllowedDesk) {
  const db = createServiceClient() ?? desk.supabase;
  const profiles = await cachedPulseProfiles()
    .catch(() => fetchPulseProfiles(db))
    .catch(() => [] as Awaited<ReturnType<typeof fetchPulseProfiles>>);
  const adminIds = desk.admin ? new Set<string>() : await fetchAdminUserIds(db as never);
  if (staffAdminFilterFailed(adminIds, desk.admin)) {
    return <p className="desk-empty" role="status">Could not load place insights. Refresh to try again.</p>;
  }
  const filterIds = adminIds instanceof Set ? adminIds : new Set<string>();
  const place = placeBreakdown(profilesStaffCanList(profiles, filterIds, desk.admin));

  return (
    <>
      <div className="desk-stats">
        <Stat label="India" value={place.indiaCount} />
        <Stat label="Outside India" value={place.abroadCount} />
      </div>
      <div className="desk-break-grid">
        <BreakdownCard title="Region" rows={place.region} />
        <BreakdownCard title="India — state" rows={place.states} />
        <BreakdownCard title="Top cities" rows={place.cities} />
        <BreakdownCard title="Outside India" rows={place.abroad} />
      </div>
    </>
  );
}
