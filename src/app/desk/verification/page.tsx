import { DeskLane } from "@/app/desk/desk-lane";
import { DeskPager } from "@/app/desk/desk-pager";
import { AutoSelect } from "@/app/desk/auto-select";
import { requireDesk } from "@/lib/desk/access";
import { cachedStaffRoster } from "@/lib/desk/cached";
import { deskPage, deskRange } from "@/lib/desk/pager";
import { staffOptionLabel } from "@/lib/desk/staff-options";
import { createServiceClient } from "@/lib/supabase/server";
import { VerificationBoard, type VerificationLine } from "@/app/desk/verification/verification-board";
import { formatIstDateTime } from "@/lib/time/ist";
import { evidenceStore, listEvidencePaths, purgeExpiredEvidence } from "@/lib/verification/evidence";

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
  const db = createServiceClient() ?? desk.supabase;
  const openStatuses = status ? [status] : [...statuses];
  const listedQuery = db
    .from("profile_verification_cases")
    .select("id, profile_id, document_type, status, created_at, evidence_delete_after, review_note, appeal_note, assigned_to, due_at", { count: "exact" })
    .order("created_at", { ascending: true });
  const listed = await (status === "requested"
    ? listedQuery.or("status.eq.requested,status.is.null")
    : listedQuery.in("status", openStatuses)
  ).range(from, to);
  const fallback = listed.error
    ? await db
        .from("profile_verification_cases")
        .select("id, profile_id, document_type, status, created_at, evidence_delete_after, review_note, appeal_note", { count: "exact" })
        .in("status", openStatuses)
        .order("created_at", { ascending: true })
        .range(from, to)
    : null;
  const rawCases = (fallback ? fallback.data : listed.data) ?? [];
  const matchedCount = (fallback ? fallback.count : listed.count) ?? rawCases.length;
  const cases = rawCases;
  const roster = await cachedStaffRoster().catch(() => []);
  const staff = roster.map((row) => ({ id: row.id, label: staffOptionLabel(row) }));
  const store = await evidenceStore();
  if (store) await purgeExpiredEvidence(store).catch(() => undefined);
  const names = cases.length
    ? await db.from("profiles").select("id, subject_full_name").in("id", [...new Set(cases.map((item) => String(item.profile_id)))])
    : { data: [] as { id: string; subject_full_name?: string | null }[] };
  const profileName = new Map((names.data ?? []).map((row) => [String(row.id), String(row.subject_full_name ?? "").trim() || "Profile"]));
  const lines: VerificationLine[] = await Promise.all(
    cases.map(async (item) => {
      let files: { name: string; url: string }[] = [];
      if (store) {
        try {
          const paths = await listEvidencePaths(store, String(item.profile_id), String(item.id));
          files = paths.map((path) => {
            const name = path.split("/").pop() || "document";
            return { name, url: `/desk/verification/file/${item.id}/${encodeURIComponent(name)}` };
          });
        } catch {
          files = [];
        }
      }
      const assignedTo = "assigned_to" in item && item.assigned_to ? String(item.assigned_to) : null;
      const state = String(item.status ?? "requested");
      return {
        id: String(item.id),
        title: profileName.get(String(item.profile_id)) || "Identity check",
        status: state,
        statusLabel: state.replace(/_/g, " "),
        when: formatIstDateTime(String(item.created_at)),
        assignee: assignedTo ? staff.find((person) => person.id === assignedTo)?.label || "Staff" : "Unassigned",
        assignedTo,
        createdAt: item.created_at ? String(item.created_at) : null,
        dueAt: "due_at" in item && item.due_at ? String(item.due_at) : null,
        note: String(item.review_note ?? ""),
        appealNote: "appeal_note" in item && item.appeal_note ? String(item.appeal_note) : "",
        profileHref: `/desk/people?open=${item.profile_id}&peek=profile`,
        files,
      };
    }),
  );
  return (
    <section className="desk-panel">
      <DeskLane kind="cases" />
      <header className="desk-panel-head"><div><p className="browse-kicker">Verify</p><h2>Cases</h2></div><p>{matchedCount} {status ? status.replace(/_/g, " ") : "in every status"} {matchedCount === 1 ? "case" : "cases"}</p></header>
      <form className="desk-id-search" action="/desk/verification" method="get">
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
      </form>
      {lines.length ? (
        <VerificationBoard cases={lines} meId={desk.me?.id ?? null} staff={staff} />
      ) : (
        <p className="desk-empty">No verification cases are waiting.</p>
      )}
      <DeskPager path="/desk/verification" page={page} count={matchedCount} extra={{ status: status || "all" }} always />
    </section>
  );
}
