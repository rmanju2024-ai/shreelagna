import { after } from "next/server";
import { DeskLane } from "@/app/desk/desk-lane";
import { DeskPager } from "@/app/desk/desk-pager";
import { AutoSelect } from "@/app/desk/auto-select";
import { DeskFilterForm } from "@/app/desk/desk-filter-form";
import { requireDesk } from "@/lib/desk/access";
import { cachedStaffRoster } from "@/lib/desk/cached";
import { deskPage, deskRange } from "@/lib/desk/pager";
import { staffOptionLabel } from "@/lib/desk/staff-options";
import { createServiceClient } from "@/lib/supabase/server";
import { VerificationBoard, type VerificationLine } from "@/app/desk/verification/verification-board";
import { formatIstDateTime } from "@/lib/time/ist";
import { purgeExpiredEvidence } from "@/lib/verification/evidence";

export default async function DeskVerificationPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; page?: string }>;
}) {
  const desk = await requireDesk("/desk/verification");
  if (!desk.allowed) return null;
  const { status: statusRaw, page: pageRaw } = await searchParams;
  const page = deskPage(pageRaw);
  const { from, to } = deskRange(page);
  const statuses = ["requested", "in_review", "appealed", "approved", "rejected", "expired", "withdrawn"] as const;
  const picked = String(statusRaw ?? "requested");
  const status = picked === "all" ? "" : statuses.includes(picked as (typeof statuses)[number]) ? picked : "requested";
  const store = createServiceClient();
  const db = store ?? desk.supabase;
  const columns = "id, profile_id, status, created_at, updated_at, review_note, appeal_note" as const;
  function list<Fields extends string>(fields: Fields) {
    const query = db.from("profile_verification_cases").select(fields, { count: "exact" })
      .order("created_at").order("id").range(from, to);
    if (status === "requested") return query.or("status.eq.requested,status.is.null");
    return status ? query.eq("status", status) : query;
  }
  const [listed, roster] = await Promise.all([
    list(`${columns}, assigned_to, due_at`),
    cachedStaffRoster().catch(() => []),
  ]);
  const fallback = listed.error?.code === "42703" || listed.error?.code === "PGRST204" ? await list(columns) : null;
  const result = fallback ?? listed;
  const cases = result.data ?? [];
  const matchedCount = result.count ?? cases.length;
  const staff = roster.map((row) => ({ id: row.id, label: staffOptionLabel(row) }));
  const staffLabels = new Map(staff.map((person) => [person.id, person.label]));
  if (store && page === 1 && !result.error) after(() => purgeExpiredEvidence(store));
  const names = cases.length
    ? await db.from("profiles").select("id, subject_full_name").in("id", [...new Set(cases.map((item) => String(item.profile_id)))])
    : { data: [] as { id: string; subject_full_name?: string | null }[] };
  const profileName = new Map((names.data ?? []).map((row) => [String(row.id), String(row.subject_full_name ?? "").trim() || "Profile"]));
  const lines: VerificationLine[] = cases.map((item) => {
    const assignedTo = "assigned_to" in item && item.assigned_to ? String(item.assigned_to) : null;
    const state = String(item.status ?? "requested");
    return {
      id: String(item.id),
      title: profileName.get(String(item.profile_id)) || "Identity check",
      status: state,
      statusLabel: state.replace(/_/g, " "),
      when: formatIstDateTime(String(item.created_at)),
      assignee: assignedTo ? staffLabels.get(assignedTo) ?? "Staff" : "Unassigned",
      assignedTo,
      version: String(item.updated_at),
      createdAt: item.created_at ? String(item.created_at) : null,
      dueAt: "due_at" in item && item.due_at ? String(item.due_at) : null,
      note: String(item.review_note ?? ""),
      appealNote: String(item.appeal_note ?? ""),
      profileHref: `/desk/people?open=${item.profile_id}&peek=profile`,
    };
  });
  return (
    <section className="desk-panel">
      <DeskLane kind="cases" />
      <header className="desk-panel-head"><div><p className="browse-kicker">Verify</p><h2>Cases</h2></div>{result.error ? null : <p>{matchedCount} {status ? status.replace(/_/g, " ") : "in every status"} {matchedCount === 1 ? "case" : "cases"}</p>}</header>
      <DeskFilterForm className="desk-id-search" action="/desk/verification">
        <AutoSelect
          name="status"
          label="Status"
          value={status || "all"}
          options={[
            { id: "all", label: "All statuses" },
            { id: "requested", label: "Requested" },
            { id: "in_review", label: "In review" },
            { id: "appealed", label: "Appealed" },
            { id: "approved", label: "Approved" },
            { id: "rejected", label: "Rejected" },
            { id: "withdrawn", label: "Withdrawn" },
            { id: "expired", label: "Expired" },
          ]}
        />
      </DeskFilterForm>
      {result.error ? (
        <p className="desk-empty" role="status">Could not load verification cases. Refresh to try again.</p>
      ) : lines.length ? (
        <VerificationBoard cases={lines} meId={desk.me?.id ?? null} staff={staff} />
      ) : (
        <p className="desk-empty">No verification cases match this view.</p>
      )}
      <DeskPager path="/desk/verification" page={page} count={matchedCount} extra={{ status: status || "all" }} always />
    </section>
  );
}
