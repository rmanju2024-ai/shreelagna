import { BreakdownCard, PulseGroup, Stat } from "@/app/desk/analytics/breakdown-card";
import { requireDesk } from "@/lib/desk/access";
import { cachedDeskPulse } from "@/lib/desk/cached";

export default async function DeskAnalyticsPage() {
  const desk = await requireDesk("/desk/analytics");
  if (!desk.allowed) return null;
  const counts = await cachedDeskPulse().catch(() => null);
  if (!counts) return <p className="desk-empty" role="status">Could not load the overview. Refresh to try again.</p>;
  const { pulse, created, purchased, usage } = counts;
  const shown = pulse;

  return (
    <>
      <PulseGroup title="New profiles">
        <Stat label="Today" value={created.today} />
        <Stat label="Last 7 days" value={created.lastWeek} />
        <Stat label="Last 30 days" value={created.lastMonth} />
      </PulseGroup>
      <PulseGroup title="Total profiles">
        <Stat label="Total" value={shown.profiles} />
        <Stat label="Brides" value={shown.vadhu} />
        <Stat label="Grooms" value={shown.vara} />
        <Stat label="Live" value={shown.active} />
        <Stat label="In review" value={shown.inReview} />
        <Stat label="Draft" value={shown.draft} />
        <Stat label="On hold" value={shown.onHold} />
        <Stat label="Hidden" value={shown.hidden} />
      </PulseGroup>
      <PulseGroup title="Members">
        <Stat label="Accounts" value={pulse.members} />
        <Stat label="Signed in" value={shown.signedInNoProfile} />
        <Stat label="Draft profiles" value={shown.draft} />
      </PulseGroup>
      <PulseGroup title="Tickets">
        <Stat label="New" value={pulse.ticketsNew} />
        <Stat label="In progress" value={pulse.ticketsBusy} />
        <Stat label="On hold" value={pulse.ticketsHold} />
        <Stat label="Closed" value={pulse.ticketsDone} />
      </PulseGroup>
      <PulseGroup title="Interest">
        <Stat label="Pending" value={pulse.interestsPending} />
        <Stat label="Accepted" value={pulse.interestsAccepted} />
        <Stat label="Views (7 days)" value={pulse.viewsWeek} />
      </PulseGroup>
      <div className="desk-break-grid">
        <BreakdownCard title="New profiles by month" rows={created.monthly} />
        <BreakdownCard title="Plans purchased" rows={purchased.monthly} />
        <BreakdownCard title="Plans in use" rows={usage.rows} />
      </div>
    </>
  );
}
