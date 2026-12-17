import { BreakdownCard, Stat } from "@/app/desk/analytics/breakdown-card";
import { requireDesk } from "@/lib/desk/access";
import { fetchAdminUserIds, profilesStaffCanList, staffAdminFilterFailed } from "@/lib/desk/admin-ids";
import { cachedPulseMedia, cachedPulseProfiles, cachedWeekPresence } from "@/lib/desk/cached";
import { healthBreakdown, tallyWeekPresence } from "@/lib/desk/breakdown";
import { fetchPulseMedia, fetchPulseProfiles, fetchWeekPresence } from "@/lib/desk/pulse-profiles";
import { createServiceClient } from "@/lib/supabase/server";
import { istDayKey, istWeekStartKey } from "@/lib/time/ist";

type AllowedDesk = Extract<Awaited<ReturnType<typeof requireDesk>>, { allowed: true }>;

export default async function AnalyticsHealthPage() {
  const desk = await requireDesk("/desk/analytics/health");
  if (!desk.allowed) return null;
  const view = await loadHealth(desk).catch((error) => {
    console.error("Desk analytics health failed", error);
    return null;
  });
  return view ?? <p className="desk-empty" role="status">Could not load quality insights. Refresh to try again.</p>;
}

async function loadHealth(desk: AllowedDesk) {
  const db = createServiceClient() ?? desk.supabase;
  const now = new Date();
  const [profiles, media, visits] = await Promise.all([
    cachedPulseProfiles().catch(() => fetchPulseProfiles(db)).catch(() => []),
    cachedPulseMedia().catch(() => fetchPulseMedia(db)).catch(() => []),
    cachedWeekPresence()
      .catch(() => fetchWeekPresence(db, istWeekStartKey(now), istDayKey(now)))
      .catch(() => []),
  ]);
  const adminIds = desk.admin ? new Set<string>() : await fetchAdminUserIds(db as never);
  if (staffAdminFilterFailed(adminIds, desk.admin)) {
    return <p className="desk-empty" role="status">Could not load health insights. Refresh to try again.</p>;
  }
  const filterIds = adminIds instanceof Set ? adminIds : new Set<string>();
  const visible = profilesStaffCanList(profiles, filterIds, desk.admin);
  const health = healthBreakdown(visible, media);
  const week = tallyWeekPresence(visits, 4);

  return (
    <>
      <div className="desk-stats">
        <Stat label="Mandatory complete" value={health.completed} />
        <Stat label="Mandatory missing" value={health.uncompleted} />
        <Stat label="All fields complete" value={health.allFields} />
        <Stat label="Optional missing" value={health.optionalOpen} />
        <Stat label="On 4+ days this week" value={week.activeCount} />
        <Stat label="Quiet ≥ 1 week" value={health.inactiveWeek} />
        <Stat label="Quiet ≥ 2 weeks" value={health.inactive2Weeks} />
        <Stat label="Quiet ≥ 4 weeks" value={health.inactive4Weeks} />
        <Stat label="Quiet ≥ 3 months" value={health.inactive3Months} />
        <Stat label="Quiet ≥ 6 months" value={health.inactive6Months} />
      </div>
      <div className="desk-break-grid">
        <BreakdownCard title="Days on site this week" rows={week.bands} />
        <BreakdownCard title="Quiet since" rows={health.idle} />
        <BreakdownCard title="Photo, video, voice" rows={health.media} />
        <BreakdownCard title="Profile status" rows={health.status} />
      </div>
    </>
  );
}
