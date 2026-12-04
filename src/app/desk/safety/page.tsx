import { DeskLane } from "@/app/desk/desk-lane";
import { DeskPager } from "@/app/desk/desk-pager";
import { requireDesk } from "@/lib/desk/access";
import { cachedStaffRoster } from "@/lib/desk/cached";
import { createServiceClient } from "@/lib/supabase/server";
import { SafetyBoard, type SafetyLine } from "@/app/desk/safety/safety-board";
import { loadSafetyChat } from "@/app/desk/safety/thread-peek";
import { AutoSelect } from "@/app/desk/auto-select";
import {
  loadSafetyParties,
  safetyCategoryLabel,
  safetyPartyLabel,
  safetyStatusLabel,
} from "@/lib/desk/safety-cases";
import { deskPage, deskRange } from "@/lib/desk/pager";
import { pairIsBlocked } from "@/lib/desk/safety-actions";
import { staffOptionLabel } from "@/lib/desk/staff-options";
import { formatIstDateTime } from "@/lib/time/ist";
import { profileOpenHref } from "@/lib/ui/dismiss";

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
  const full = db
    .from("safety_reports")
    .select("id, category, details, status, staff_note, created_at, reviewed_at, reviewed_by, reporter_profile_id, reported_profile_id, assigned_to, due_at", { count: "exact" })
    .order("created_at", { ascending: true });
  const listed = await (status === "new" ? full.or("status.eq.new,status.is.null") : status ? full.eq("status", status) : full).range(from, to);
  const basic = db
    .from("safety_reports")
    .select("id, category, details, status, staff_note, created_at, reviewed_at, reviewed_by, reporter_profile_id, reported_profile_id", { count: "exact" })
    .order("created_at", { ascending: true });
  const fallback = listed.error
    ? await (status === "new" ? basic.or("status.eq.new,status.is.null") : status ? basic.eq("status", status) : basic).range(from, to)
    : null;
  const cases = (fallback ? fallback.data : listed.data) ?? [];
  const matchedCount = (fallback ? fallback.count : listed.count) ?? cases.length;
  const roster = await cachedStaffRoster().catch(() => []);
  const staff = roster.map((row) => ({ id: row.id, label: staffOptionLabel(row) }));
  const people = await loadSafetyParties(
    db as never,
    cases.flatMap((item) => [item.reporter_profile_id, item.reported_profile_id]),
  );
  const reportIds = cases.map((item) => String(item.id));
  const noteQuery = reportIds.length
    ? await db
        .from("safety_notes")
        .select("id, report_id, body, created_at, created_by")
        .in("report_id", reportIds)
        .order("created_at", { ascending: true })
    : { data: [] as { id: string; report_id: string; body: string; created_at: string; created_by: string | null }[], error: null };
  const noteRows = noteQuery.error ? [] : (noteQuery.data ?? []);
  const authorIds = [...new Set(noteRows.map((row) => String(row.created_by ?? "")).filter(Boolean))];
  const authors = authorIds.length
    ? await db.from("app_users").select("id, display_name").in("id", authorIds)
    : { data: [] as { id: string; display_name: string | null }[] };
  const reportedIds = [...new Set(cases.map((item) => String(item.reported_profile_id ?? "")).filter(Boolean))];
  const partyIds = [...new Set(cases.flatMap((item) => [String(item.reporter_profile_id ?? ""), String(item.reported_profile_id ?? "")]).filter(Boolean))];
  const statusQuery = reportedIds.length
    ? await db.from("profiles").select("id, status").in("id", reportedIds)
    : { data: [] as { id: string; status: string | null }[] };
  const blockQuery = partyIds.length
    ? await db.from("member_blocks").select("blocker_profile_id, blocked_profile_id, by_staff").in("blocker_profile_id", partyIds)
    : { data: [] as { blocker_profile_id: string; blocked_profile_id: string; by_staff?: boolean }[], error: null };
  const blockFallback = blockQuery.error
    ? await db.from("member_blocks").select("blocker_profile_id, blocked_profile_id").in("blocker_profile_id", partyIds)
    : null;
  const hiddenIds = new Set(
    (statusQuery.data ?? []).filter((row) => row.status === "hidden").map((row) => String(row.id)),
  );
  const blockSource = ((blockFallback ? blockFallback.data : blockQuery.data) ?? []) as {
    blocker_profile_id: string;
    blocked_profile_id: string;
    by_staff?: boolean;
  }[];
  const blockRows = blockSource
    .filter((row) => blockFallback || row.by_staff === true)
    .map((row) => ({
      blocker: String(row.blocker_profile_id),
      blocked: String(row.blocked_profile_id),
    }));
  const staffName = new Map(roster.map((row) => [row.id, staffOptionLabel(row)]));
  for (const row of authors.data ?? []) {
    if (!staffName.has(String(row.id))) staffName.set(String(row.id), row.display_name?.trim() || "Staff");
  }
  const lines: SafetyLine[] = await Promise.all(
    cases.map(async (item) => {
      const reporter = people.get(item.reporter_profile_id);
      const reported = people.get(item.reported_profile_id);
      const status = String(item.status ?? "new");
      const chat = await loadSafetyChat(db as never, item.reporter_profile_id, item.reported_profile_id);
      return {
        id: String(item.id),
        title: safetyCategoryLabel(item.category),
        status,
        statusLabel: safetyStatusLabel(status),
        statusClass: status === "resolved" || status === "dismissed" ? "is-done" : status === "in_review" ? "is-busy" : "is-new",
        when: item.created_at ? formatIstDateTime(String(item.created_at)) : "Recently",
        assignee:
          ("assigned_to" in item && item.assigned_to ? staff.find((person) => person.id === item.assigned_to)?.label : null) ||
          "Unassigned",
        assignedTo: "assigned_to" in item && item.assigned_to ? String(item.assigned_to) : null,
        reporter: {
          label: reporter ? safetyPartyLabel(reporter) : safetyPartyLabel(undefined, item.reporter_profile_id),
          href: reporter ? profileOpenHref(reporter.id, "safety") : null,
          email: reporter?.email ?? null,
          place: reporter?.place ?? null,
        },
        reported: {
          label: reported ? safetyPartyLabel(reported) : safetyPartyLabel(undefined, item.reported_profile_id),
          href: reported ? profileOpenHref(reported.id, "safety") : null,
          place: reported?.place ?? null,
          previewHref: reported ? profileOpenHref(reported.id, "safety") : null,
          editHref: reported ? `/desk/people?open=${reported.id}&peek=edit` : null,
        },
        details: item.details?.trim() || "No extra details.",
        staffNote: item.staff_note ?? "",
        notes: (() => {
          const saved = noteRows
            .filter((row) => String(row.report_id) === String(item.id))
            .map((row) => ({
              id: String(row.id),
              body: String(row.body ?? ""),
              when: row.created_at ? formatIstDateTime(String(row.created_at)) : "",
              by: staffName.get(String(row.created_by ?? "")) || "Staff",
            }));
          if (saved.length || !item.staff_note?.trim()) return saved;
          const reviewed = "reviewed_at" in item && item.reviewed_at ? formatIstDateTime(String(item.reviewed_at)) : "";
          const writer = "reviewed_by" in item && item.reviewed_by ? staffName.get(String(item.reviewed_by)) : "";
          return [{ id: `${item.id}-note`, body: item.staff_note.trim(), when: reviewed, by: writer || "Staff" }];
        })(),
        createdAt: item.created_at ? String(item.created_at) : null,
        dueAt: "due_at" in item && item.due_at ? String(item.due_at) : null,
        hidden: hiddenIds.has(String(item.reported_profile_id)),
        blocked: pairIsBlocked(blockRows, String(item.reporter_profile_id), String(item.reported_profile_id)),
        chat,
      };
    }),
  );
  return (
    <section className="desk-panel">
      <DeskLane kind="cases" />
      <header className="desk-panel-head">
        <div>
          <p className="browse-kicker">Safety</p>
          <h2>Reports</h2>
        </div>
        <p>
          {matchedCount} {status === "new" ? "new" : status === "in_review" ? "in review" : status === "resolved" ? "resolved" : status === "dismissed" ? "dismissed" : ""}{" "}
          {matchedCount === 1 ? "report" : "reports"}
        </p>
      </header>
      <form className="desk-id-search" action="/desk/safety" method="get">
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
      </form>
      {lines.length ? (
        <SafetyBoard cases={lines} meId={desk.me?.id ?? null} staff={staff} />
      ) : (
        <p className="desk-empty">No safety reports yet.</p>
      )}
      <DeskPager path="/desk/safety" page={page} count={matchedCount} extra={{ status: status || "all" }} always />
    </section>
  );
}
