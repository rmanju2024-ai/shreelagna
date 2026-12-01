import { DeskLane } from "@/app/desk/desk-lane";
import { DeskPager } from "@/app/desk/desk-pager";
import { requireDesk } from "@/lib/desk/access";
import { cachedStaffRoster } from "@/lib/desk/cached";
import { createServiceClient } from "@/lib/supabase/server";
import { updateSafetyCase } from "@/app/desk/safety/actions";
import { SafetyThreadPeek } from "@/app/desk/safety/thread-peek";
import { AutoSelect } from "@/app/desk/auto-select";
import { AssignBar, SlaMark } from "@/app/desk/queue-tools";
import {
  loadSafetyParties,
  safetyCategoryLabel,
  safetyPartyLabel,
  safetyStatusLabel,
} from "@/lib/desk/safety-cases";
import { deskPage, deskRange } from "@/lib/desk/pager";
import { staffOptionLabel } from "@/lib/desk/staff-options";
import { formatIstDateTime } from "@/lib/time/ist";
import { btnPrimary } from "@/lib/ui/classes";
import { SaveSubmit } from "@/components/save-submit";
import Link from "next/link";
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
    .select("id, category, details, status, staff_note, created_at, reporter_profile_id, reported_profile_id, assigned_to, due_at", { count: "exact" })
    .order("created_at", { ascending: false });
  const listed = await (status ? full.eq("status", status) : full).range(from, to);
  const basic = db
    .from("safety_reports")
    .select("id, category, details, status, staff_note, created_at, reporter_profile_id, reported_profile_id", { count: "exact" })
    .order("created_at", { ascending: false });
  const fallback = listed.error ? await (status ? basic.eq("status", status) : basic).range(from, to) : null;
  const cases = (fallback ? fallback.data : listed.data) ?? [];
  const matchedCount = (fallback ? fallback.count : listed.count) ?? cases.length;
  const roster = await cachedStaffRoster().catch(() => []);
  const staff = roster.map((row) => ({ id: row.id, label: staffOptionLabel(row) }));
  const people = await loadSafetyParties(
    db as never,
    cases.flatMap((item) => [item.reporter_profile_id, item.reported_profile_id]),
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
      {cases.length ? (
        <ul className="desk-safety-list">
          {cases.map((item) => {
            const reporter = people.get(item.reporter_profile_id);
            const reported = people.get(item.reported_profile_id);
            return (
              <li key={item.id} className="desk-safety-case">
                <header className="desk-safety-case-head">
                  <strong>{safetyCategoryLabel(item.category)}</strong>
                  <span className={`desk-pill ${item.status === "resolved" || item.status === "dismissed" ? "is-done" : item.status === "in_review" ? "is-busy" : "is-new"}`}>
                    {safetyStatusLabel(item.status)}
                  </span>
                  <span className="desk-pill is-hold">
                    {("assigned_to" in item && item.assigned_to ? staff.find((person) => person.id === item.assigned_to)?.label : null) || "Unassigned"}
                  </span>
                  <time>{item.created_at ? formatIstDateTime(String(item.created_at)) : "Recently"}</time>
                </header>
                <dl className="desk-safety-parties">
                  <div>
                    <dt>Who raised it</dt>
                    <dd>
                      {reporter ? (
                        <Link href={profileOpenHref(reporter.id, "safety")}>{safetyPartyLabel(reporter)}</Link>
                      ) : (
                        safetyPartyLabel(undefined, item.reporter_profile_id)
                      )}
                      {reporter?.email ? <small>{reporter.email}</small> : null}
                      {reporter?.place ? <small>{reporter.place}</small> : null}
                    </dd>
                  </div>
                  <div>
                    <dt>Who they flagged</dt>
                    <dd>
                      {reported ? (
                        <Link href={profileOpenHref(reported.id, "safety")}>{safetyPartyLabel(reported)}</Link>
                      ) : (
                        safetyPartyLabel(undefined, item.reported_profile_id)
                      )}
                      {reported?.place ? <small>{reported.place}</small> : null}
                      {reported ? (
                        <span className="desk-safety-links">
                          <Link href={profileOpenHref(reported.id, "safety")}>Preview</Link>
                          <Link href={`/desk/people?open=${reported.id}&peek=edit`}>Edit in desk</Link>
                        </span>
                      ) : null}
                    </dd>
                  </div>
                </dl>
                <p className="desk-safety-note">
                  <span>What they wrote</span>
                  {item.details?.trim() || "No extra details."}
                </p>
                <SlaMark
                  createdAt={item.created_at}
                  dueAt={"due_at" in item ? String(item.due_at ?? "") : null}
                  status={item.status}
                  assignedTo={"assigned_to" in item ? String(item.assigned_to ?? "") : null}
                />
                <SafetyThreadPeek
                  db={db}
                  reporterId={item.reporter_profile_id}
                  reportedId={item.reported_profile_id}
                />
                <AssignBar
                  kind="safety"
                  id={item.id}
                  assignedTo={"assigned_to" in item ? String(item.assigned_to ?? "") : null}
                  meId={desk.me?.id ?? null}
                  staff={staff}
                />
                <form action={updateSafetyCase} className="desk-safety-tools">
                  <input type="hidden" name="id" value={item.id} />
                  <select name="status" defaultValue={item.status} aria-label="Case status">
                    <option value="new">New</option>
                    <option value="in_review">In review</option>
                    <option value="resolved">Resolved</option>
                    <option value="dismissed">Dismissed</option>
                  </select>
                  <input name="staff_note" defaultValue={item.staff_note ?? ""} placeholder="Staff note" />
                  <label className="desk-check-row">
                    <input type="checkbox" name="hide_profile" />
                    Hide reported profile
                  </label>
                  <label className="desk-check-row">
                    <input type="checkbox" name="block_both" />
                    Block both sides
                  </label>
                  <label className="desk-check-row">
                    <input type="checkbox" name="freeze_chat" />
                    Freeze their chat
                  </label>
                  <SaveSubmit className={btnPrimary} />
                </form>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="desk-empty">No safety reports yet.</p>
      )}
      <DeskPager path="/desk/safety" page={page} count={matchedCount} extra={{ status: status || "all" }} />
    </section>
  );
}
