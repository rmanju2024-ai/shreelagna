import { AutoSelect } from "@/app/desk/auto-select";
import { DeskFilterForm } from "@/app/desk/desk-filter-form";
import { DeskPager } from "@/app/desk/desk-pager";
import { requireDesk } from "@/lib/desk/access";
import { cachedAuditPage } from "@/lib/desk/cached";
import { auditActionLabel, houseRoleLabel } from "@/lib/desk/breakdown";
import { auditDetails } from "@/lib/desk/audit-log";
import { fetchAuditPage, parseAuditKind } from "@/lib/desk/audit-rows";
import { loadAuditSubjects, subjectKey } from "@/lib/desk/audit-subjects";
import { deskPage, deskRange } from "@/lib/desk/pager";
import { createServiceClient } from "@/lib/supabase/server";
import { formatIstDateTime } from "@/lib/time/ist";
import { btnGhost } from "@/lib/ui/classes";
import Link from "next/link";

const ACTION_FILTERS = [
  { id: "all", label: "All actions" },
  { id: "profile", label: "Profiles" },
  { id: "media", label: "Media" },
  { id: "membership", label: "Plans" },
  { id: "safety", label: "Safety" },
  { id: "verification", label: "Verification" },
  { id: "staff", label: "Staff" },
] as const;

export default async function DeskAuditPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; kind?: string }>;
}) {
  const desk = await requireDesk("/desk/audit");
  if (!desk.allowed) return null;
  const { page: rawPage, kind: kindRaw } = await searchParams;
  const kind = parseAuditKind(kindRaw);
  const page = deskPage(rawPage);
  const { from, to } = deskRange(page);
  const db = createServiceClient() ?? desk.supabase;
  const result = await cachedAuditPage(from, to, kind)
    .catch(() => fetchAuditPage(desk.supabase, from, to, kind))
    .catch(() => null);
  if (!result) return <p className="desk-empty" role="status">Could not load the audit log. Refresh to try again.</p>;
  const { rows, total, actors } = result;
  const actorById = new Map(actors.map((row) => [row.id, row]));
  const subjects = await loadAuditSubjects(db as never, rows);
  const exportHref = kind === "all" ? "/desk/audit/export" : `/desk/audit/export?kind=${encodeURIComponent(kind)}`;

  return (
    <div className="desk-audit">
      <DeskFilterForm className="desk-id-search" action="/desk/audit">
        <AutoSelect name="kind" label="Show" value={kind} options={[...ACTION_FILTERS]} />
      </DeskFilterForm>
      <div className="desk-audit-toolbar">
        <p className="browse-saved-note">
          {total} {total === 1 ? "event" : "events"}. Newest first. Staff and admin moves only; ticket work stays on Cases.
        </p>
        {desk.admin ? (
          <a href={exportHref} className={btnGhost}>
            Export latest 5,000
          </a>
        ) : null}
      </div>
      {rows.length ? (
        <div className="desk-audit-scroll" role="region" aria-label="Staff and admin audit events" tabIndex={0}>
          <table className="desk-audit-table">
            <thead>
              <tr>
                <th>Time (IST)</th>
                <th>Actor</th>
                <th>Role</th>
                <th>Action</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const actor = row.actor_user_id ? actorById.get(row.actor_user_id) : null;
                const name = actor?.display_name || actor?.email || houseRoleLabel(row.actor_role);
                const subject = subjects.get(subjectKey(row.entity_type, row.entity_id));
                const details = auditDetails(row, subject);
                return (
                  <tr key={row.id}>
                    <td>
                      <time dateTime={row.at}>{formatIstDateTime(row.at)}</time>
                    </td>
                    <td>
                      <strong>{name}</strong>
                      {actor?.email && actor.display_name ? <small>{actor.email}</small> : null}
                    </td>
                    <td>{houseRoleLabel(row.actor_role)}</td>
                    <td>
                      <strong>{auditActionLabel(row.action)}</strong>
                    </td>
                    <td>
                      {details || "—"}
                      {subject?.href ? (
                        <>
                          {" · "}
                          <Link href={subject.href} prefetch={false} scroll={false}>
                            Open
                          </Link>
                        </>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="desk-empty">No Staff or Admin moves logged yet{kind === "all" ? "" : " in this view"}.</p>
      )}
      <DeskPager path="/desk/audit" page={page} count={total} extra={{ ...(kind !== "all" ? { kind } : {}) }} always />
    </div>
  );
}
