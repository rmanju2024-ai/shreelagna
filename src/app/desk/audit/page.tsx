import { DeskPager } from "@/app/desk/desk-pager";
import { requireDesk } from "@/lib/desk/access";
import { cachedAuditPage } from "@/lib/desk/cached";
import { auditActionLabel, houseRoleLabel } from "@/lib/desk/breakdown";
import { auditDetails } from "@/lib/desk/audit-log";
import { fetchAuditPage } from "@/lib/desk/audit-rows";
import { loadAuditSubjects, subjectKey } from "@/lib/desk/audit-subjects";
import { deskPage, deskRange } from "@/lib/desk/pager";
import { createServiceClient } from "@/lib/supabase/server";
import { formatIstDateTime } from "@/lib/time/ist";
import { btnGhost } from "@/lib/ui/classes";

export default async function DeskAuditPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const desk = await requireDesk("/desk/audit");
  if (!desk.allowed) return null;
  const { page: rawPage } = await searchParams;
  const page = deskPage(rawPage);
  const { from, to } = deskRange(page);
  const db = createServiceClient() ?? desk.supabase;
  const result = await cachedAuditPage(from, to).catch(() => fetchAuditPage(desk.supabase, from, to)).catch(() => null);
  if (!result) return <p className="desk-empty" role="status">Could not load the audit log. Refresh to try again.</p>;
  const { rows, total, actors } = result;
  const actorById = new Map(actors.map((row) => [row.id, row]));
  const subjects = await loadAuditSubjects(db as never, rows);

  return (
    <div className="desk-audit">
      <div className="desk-audit-toolbar">
        <p className="browse-saved-note">
          {total} {total === 1 ? "event" : "events"}. Newest first.
        </p>
        <a href="/desk/audit/export" className={btnGhost}>
          Export latest 5,000
        </a>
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
                    <td>{details || "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="desk-empty">No Staff or Admin moves logged yet.</p>
      )}
      <DeskPager path="/desk/audit" page={page} count={total} always />
    </div>
  );
}
