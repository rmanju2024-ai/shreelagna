import { DeskLane } from "@/app/desk/desk-lane";
import { DeskPager } from "@/app/desk/desk-pager";
import { AutoSelect } from "@/app/desk/auto-select";
import { AssignBar, SlaMark } from "@/app/desk/queue-tools";
import { requireDesk } from "@/lib/desk/access";
import { cachedStaffRoster } from "@/lib/desk/cached";
import { deskPage, deskRange } from "@/lib/desk/pager";
import { staffOptionLabel } from "@/lib/desk/staff-options";
import { createServiceClient } from "@/lib/supabase/server";
import { reviewVerificationCase } from "@/app/desk/verification/actions";
import { btnPrimary, cardClass } from "@/lib/ui/classes";
import { SaveSubmit } from "@/components/save-submit";
import Link from "next/link";
import { EVIDENCE_BUCKET, evidenceFolder, evidenceStore, purgeExpiredEvidence } from "@/lib/verification/evidence";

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
  const picked = String(statusRaw ?? "requested");
  const status = picked === "all" ? "" : ["requested", "in_review", "appealed"].includes(picked) ? picked : "requested";
  const db = createServiceClient() ?? desk.supabase;
  const openStatuses = status ? [status] : ["requested", "in_review", "appealed"];
  const listed = await db
    .from("profile_verification_cases")
    .select("id, profile_id, document_type, status, created_at, evidence_delete_after, review_note, assigned_to, due_at", { count: "exact" })
    .in("status", openStatuses)
    .order("created_at", { ascending: true })
    .range(from, to);
  const fallback = listed.error
    ? await db
        .from("profile_verification_cases")
        .select("id, profile_id, document_type, status, created_at, evidence_delete_after, review_note", { count: "exact" })
        .in("status", openStatuses)
        .order("created_at", { ascending: true })
        .range(from, to)
    : null;
  const rawCases = (fallback ? fallback.data : listed.data) ?? [];
  const matchedCount = (fallback ? fallback.count : listed.count) ?? rawCases.length;
  const cases = rawCases;
  const roster = await cachedStaffRoster().catch(() => []);
  const staff = roster.map((row) => ({ id: row.id, label: staffOptionLabel(row) }));
  // Short-lived signed links (10 min) are created only for admins reviewing a case.
  const store = desk.admin ? await evidenceStore() : null;
  if (store) await purgeExpiredEvidence(store);
  const links = new Map<string, { name: string; url: string }[]>();
  if (store && cases?.length) {
    await Promise.all(
      cases.map(async (item) => {
        const folder = evidenceFolder(item.profile_id, item.id);
        const listed = await store.storage.from(EVIDENCE_BUCKET).list(folder);
        const signed = await Promise.all(
          (listed.data ?? []).map(async (file) => {
            const url = await store.storage.from(EVIDENCE_BUCKET).createSignedUrl(`${folder}/${file.name}`, 600);
            return url.data?.signedUrl ? { name: file.name, url: url.data.signedUrl } : null;
          }),
        );
        links.set(
          item.id,
          signed.filter((row): row is { name: string; url: string } => Boolean(row)),
        );
      }),
    );
  }
  return (
    <section className="desk-panel">
      <DeskLane kind="cases" />
      <header className="desk-panel-head"><div><p className="browse-kicker">Verify</p><h2>Cases</h2></div><p>{matchedCount} {status === "requested" ? "requested" : status === "in_review" ? "in review" : status === "appealed" ? "appealed" : ""} {matchedCount === 1 ? "case" : "cases"}</p></header>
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
          ]}
        />
      </form>
      {cases?.length ? <ul className="desk-ticket-list">{cases.map((item) => (
        <li key={item.id} className={`${cardClass} card-3d desk-ticket-row desk-profile-row`}>
          <div className="desk-profile-summary">
            <div className="desk-ticket-row-head">
              <b>{item.document_type} check</b>
              <span className="desk-profile-chip">{item.status.replace(/_/g, " ")}</span>
              <span className="desk-pill is-hold">
                {("assigned_to" in item && item.assigned_to ? staff.find((person) => person.id === String(item.assigned_to))?.label : null) || "Unassigned"}
              </span>
            </div>
            <span className="desk-ticket-meta">
              <Link href={`/desk/people?open=${item.profile_id}&peek=profile`}>Preview profile</Link>
              {" · "}Requested {new Date(item.created_at).toLocaleDateString("en-IN")}
            </span>
            <SlaMark createdAt={item.created_at} dueAt={"due_at" in item ? String(item.due_at ?? "") : null} status={item.status} assignedTo={"assigned_to" in item ? String(item.assigned_to ?? "") : null} />
            <AssignBar kind="verification" id={item.id} assignedTo={"assigned_to" in item ? String(item.assigned_to ?? "") : null} meId={desk.me?.id ?? null} staff={staff} />
            {(links.get(item.id) ?? []).length ? <span className="desk-ticket-meta">Evidence: {(links.get(item.id) ?? []).map((f, i) => <a key={f.name} href={f.url} target="_blank" rel="noreferrer">File {i + 1}</a>).reduce<React.ReactNode[]>((acc, el, i) => (i ? [...acc, " · ", el] : [el]), [])}</span> : <span className="desk-ticket-meta">No document uploaded yet</span>}
          </div>
          <form action={reviewVerificationCase} className="desk-profile-actions">
            <input type="hidden" name="id" value={item.id} />
            <select name="status" defaultValue="in_review"><option value="in_review">In review</option><option value="approved">Approve</option><option value="rejected">Reject</option><option value="expired">Expire</option></select>
            <input name="note" defaultValue={item.review_note ?? ""} maxLength={500} placeholder="Internal reason / decision note" />
            <SaveSubmit label="Save decision" className={btnPrimary} />
          </form>
        </li>
      ))}</ul> : <p className="desk-empty">No verification cases are waiting.</p>}
      <DeskPager path="/desk/verification" page={page} count={matchedCount} extra={{ status: status || "all" }} always />
    </section>
  );
}
