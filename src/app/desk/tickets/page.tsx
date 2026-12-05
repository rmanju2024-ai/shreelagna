import { DeskLane } from "@/app/desk/desk-lane";
import { Suspense } from "react";
import { DeskPager } from "@/app/desk/desk-pager";
import { AutoSelect } from "@/app/desk/auto-select";
import { TicketBoard } from "@/app/desk/tickets/ticket-board";
import { requireDesk } from "@/lib/desk/access";
import { cachedDeskTickets, cachedStaffRoster } from "@/lib/desk/cached";
import { deskPage, deskRange } from "@/lib/desk/pager";
import { staffOptionLabel } from "@/lib/desk/staff-options";
import { fetchDeskTicket, fetchDeskTickets, fetchTicketNotes, fetchTicketReplies } from "@/lib/desk/ticket-rows";

export default async function DeskTicketsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; open?: string; status?: string; sort?: string }>;
}) {
  const desk = await requireDesk("/desk/tickets");
  if (!desk.allowed) return null;
  const { page: rawPage, open: openId, status: statusRaw, sort: sortRaw } = await searchParams;
  const oldest = sortRaw !== "newest";
  const sort = oldest ? "oldest" : "newest";
  const picked = String(statusRaw ?? "new");
  const status = picked === "all" ? "" : ["new", "in_progress", "on_hold", "done"].includes(picked) ? picked : "new";
  const page = deskPage(rawPage);
  const { from, to } = deskRange(page);
  const [loaded, roster] = await Promise.all([
    cachedDeskTickets(from, to, status, oldest)
      .catch(() => fetchDeskTickets(desk.supabase, from, to, status, oldest)).catch(() => null),
    cachedStaffRoster().catch(() => [] as { id: string; email?: string | null; display_name?: string | null }[]),
  ]);
  const names = new Map(roster.map((row) => [row.id, staffOptionLabel(row)]));
  const rows = (loaded?.rows ?? []).map((row) => ({
    ...row,
    assigned_name: row.assigned_to ? names.get(String(row.assigned_to)) ?? "Staff" : null,
  }));
  const count = loaded?.count ?? 0;
  const inList = rows.find((row) => row.id === openId);
  const [extra, notes, replies] = await Promise.all([
    openId && !inList ? fetchDeskTicket(desk.supabase, openId).catch(() => null) : null,
    openId ? fetchTicketNotes(desk.supabase, openId).catch(() => null) : [],
    openId ? fetchTicketReplies(desk.supabase, openId).catch(() => null) : [],
  ]);
  return (
    <section className="desk-panel">
      <DeskLane kind="cases" />
      <header className="desk-panel-head">
        <div>
          <p className="browse-kicker">Tickets</p>
          <h2>Requests</h2>
        </div>
        {loaded ? <p>
          {count} {status === "new" ? "new" : status === "in_progress" ? "in progress" : status === "on_hold" ? "on hold" : status === "done" ? "closed" : ""}{" "}
          {count === 1 ? "ticket" : "tickets"}
        </p> : null}
      </header>
      <form className="desk-id-search" action="/desk/tickets" method="get">
        <AutoSelect
          name="status"
          label="Status"
          value={status || "all"}
          options={[
            { id: "all", label: "All statuses" },
            { id: "new", label: "New" },
            { id: "in_progress", label: "In progress" },
            { id: "on_hold", label: "On hold" },
            { id: "done", label: "Closed" },
          ]}
        />
        <AutoSelect
          name="sort"
          label="Sort"
          value={sort}
          options={[
            { id: "oldest", label: "Oldest" },
            { id: "newest", label: "Newest" },
          ]}
        />
      </form>
      {!loaded ? <p className="desk-empty" role="status">Could not load the ticket list. Try refreshing.</p> : null}
      {openId && !inList && !extra ? <p className="desk-empty" role="status">Could not open this ticket.</p> : null}
      {rows.length || extra ? (
        <Suspense fallback={<p className="desk-empty">Opening tickets…</p>}>
          <TicketBoard
            tickets={rows}
            extra={extra}
            historyId={openId}
            notes={notes}
            replies={replies}
            staff={roster.map((row) => ({ id: row.id, label: staffOptionLabel(row) }))}
            meLabel={desk.me ? staffOptionLabel(desk.me) : "Staff"}
            meId={desk.me?.id ?? null}
          >
            <DeskPager path="/desk/tickets" page={page} count={count} extra={{ status: status || "all", sort }} always />
          </TicketBoard>
        </Suspense>
      ) : loaded ? (
        <>
          <p className="desk-empty">No contact tickets match this view.</p>
          <DeskPager path="/desk/tickets" page={page} count={count} extra={{ status: status || "all", sort }} always />
        </>
      ) : null}
    </section>
  );
}
