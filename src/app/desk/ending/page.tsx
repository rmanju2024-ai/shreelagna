import { randomUUID } from "node:crypto";
import { AutoSelect } from "@/app/desk/auto-select";
import { DeskFilterForm } from "@/app/desk/desk-filter-form";
import { DeskLane } from "@/app/desk/desk-lane";
import { DeskPager } from "@/app/desk/desk-pager";
import { requireDesk } from "@/lib/desk/access";
import { deskPage } from "@/lib/desk/pager";
import { WELCOME_PLAN_NAME, planByCode } from "@/lib/membership/catalog";
import { formatIstDate } from "@/lib/time/ist";
import { renewalFilter, renewalPage } from "./renewals";
import { RenewalList } from "./send-alert";

const DAY_MS = 24 * 60 * 60 * 1000;

export default async function DeskEndingPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string | string[]; show?: string | string[] }>;
}) {
  const desk = await requireDesk("/desk/ending");
  if (!desk.allowed) return null;
  const query = await searchParams;
  const show = renewalFilter.safeParse(query.show).data ?? "both";
  const requestedPage = Math.min(deskPage(typeof query.page === "string" ? query.page : undefined), 2_147_483_647);
  let list: ReturnType<typeof renewalPage.safeParse>["data"];
  try {
    const { data, error } = await desk.supabase.rpc("list_desk_renewals", { p_show: show, p_page: requestedPage });
    list = error ? undefined : renewalPage.safeParse(data).data;
  } catch (error) {
    console.error("Desk renewals failed", error);
    list = undefined;
  }
  const now = list ? Date.parse(list.asOf) : 0;
  const lines = list?.rows.map((row) => {
    const until = new Date(row.endsAt);
    const date = formatIstDate(until);
    const days = Math.ceil((until.getTime() - now) / DAY_MS);
    const when = until.getTime() <= now
      ? days === 0 ? "Ended today" : `Ended ${date}`
      : days <= 1 ? "Ends tomorrow" : `Ends in ${days} days`;
    const label = row.kind === "paid"
      ? (row.planName?.trim().slice(0, 40) || planByCode(row.planCode)?.name || "Paid")
      : row.kind === "welcome" ? WELCOME_PLAN_NAME : "Licence ended";
    return {
      profileId: row.profileId,
      title: row.subjectName || row.displayName || row.email || "Member",
      code: row.memberCode || "",
      detail: [label, when, date, row.mobile, row.email].filter(Boolean).join(" · "),
    };
  }) ?? [];
  const countLabel = show === "ending" ? "ending this week" : show === "expired" ? "expired" : "to follow up";

  return (
    <section className="desk-panel">
      <DeskLane kind="covers" />
      <header className="desk-panel-head">
        <div>
          <p className="browse-kicker">Covers</p>
          <h2>Renew</h2>
        </div>
        {list ? <p>{list.total} {countLabel}</p> : null}
      </header>
      <DeskFilterForm className="desk-id-search" action="/desk/ending">
        <AutoSelect
          name="show"
          label="Show"
          value={show}
          options={[
            { id: "both", label: "Ending and expired" },
            { id: "ending", label: "Ending this week" },
            { id: "expired", label: "Expired" },
          ]}
        />
      </DeskFilterForm>
      {!list ? (
        <p className="desk-empty" role="alert">Could not load renewals. Reload the page to try again.</p>
      ) : lines.length ? (
        <RenewalList key={`${show}:${list.page}`} show={show} lines={lines} initialRequestId={randomUUID()} />
      ) : (
        <p className="desk-empty">No members in this list.</p>
      )}
      {list ? <DeskPager path="/desk/ending" page={list.page} count={list.total} extra={{ show }} always /> : null}
    </section>
  );
}
