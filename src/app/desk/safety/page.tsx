import Link from "next/link";
import { DeskLane } from "@/app/desk/desk-lane";
import { DeskPager } from "@/app/desk/desk-pager";
import { requireDesk } from "@/lib/desk/access";
import { createServiceClient } from "@/lib/supabase/server";
import { SafetyBoard } from "@/app/desk/safety/safety-board";
import { AutoSelect } from "@/app/desk/auto-select";
import { DeskFilterForm } from "@/app/desk/desk-filter-form";
import { deskPage, deskRange } from "@/lib/desk/pager";
import { loadSafetyQueue } from "./queue";

export default async function DeskSafetyPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; page?: string }>;
}) {
  const desk = await requireDesk("/desk/safety");
  if (!desk.allowed) return null;
  const { status: statusRaw, page: pageRaw } = await searchParams;
  const page = deskPage(pageRaw);
  const { from, to } = deskRange(page);
  const picked = String(statusRaw ?? "new");
  const status = picked === "all" ? "" : ["new", "in_review", "resolved", "dismissed"].includes(picked) ? picked : "new";
  const db = createServiceClient() ?? desk.supabase;
  let cases: Awaited<ReturnType<typeof loadSafetyQueue>>["cases"] = [];
  let staff: Awaited<ReturnType<typeof loadSafetyQueue>>["staff"] = [];
  let count = 0;
  let outOfRange = false;
  let loadFailed = false;
  try {
    ({ cases, staff, count, outOfRange } = await loadSafetyQueue(db, status, from, to));
  } catch (error) {
    console.error("Desk safety queue failed", error);
    loadFailed = true;
  }
  return (
    <section className="desk-panel">
      <DeskLane kind="cases" />
      <header className="desk-panel-head">
        <div>
          <p className="browse-kicker">Safety</p>
          <h2>Reports</h2>
        </div>
        {!loadFailed && !outOfRange ? <p>
          {count} {status === "new" ? "new" : status === "in_review" ? "in review" : status === "resolved" ? "resolved" : status === "dismissed" ? "dismissed" : ""}{" "}
          {count === 1 ? "report" : "reports"}
        </p> : null}
      </header>
      <DeskFilterForm className="desk-id-search" action="/desk/safety">
        <AutoSelect
          name="status"
          label="Status"
          value={status || "all"}
          options={[
            { id: "all", label: "All statuses" },
            { id: "new", label: "New" },
            { id: "in_review", label: "In review" },
            { id: "resolved", label: "Resolved" },
            { id: "dismissed", label: "Dismissed" },
          ]}
        />
      </DeskFilterForm>
      {loadFailed ? (
        <p className="desk-empty" role="status">Could not load safety reports. Refresh to try again.</p>
      ) : (
        <>
          <SafetyBoard cases={cases} meId={desk.me?.id ?? null} staff={staff} admin={desk.admin} outOfRange={outOfRange} />
          {outOfRange ? (
            <p className="desk-empty">
              There are no reports on this page. <Link prefetch={false} scroll={false} href={`/desk/safety?status=${status || "all"}`}>Go to the first page</Link>
            </p>
          ) : <DeskPager path="/desk/safety" page={page} count={count} extra={{ status: status || "all" }} always />}
        </>
      )}
    </section>
  );
}
