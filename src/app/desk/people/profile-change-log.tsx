import { DeskPager } from "@/app/desk/desk-pager";
import { requireDesk } from "@/lib/desk/access";
import { deskPage } from "@/lib/desk/pager";
import { formatIstDateTime } from "@/lib/time/ist";
import { createServiceClient } from "@/lib/supabase/server";

type Change = { field?: string; from?: string; to?: string };
type LogRow = {
  id: number;
  at: string;
  actor_role?: string | null;
  metadata?: { by?: string; changes?: Change[] } | null;
};

const PAGE = 10;

export async function ProfileChangeLog({
  profileId,
  pageRaw,
  member,
}: {
  profileId: string;
  pageRaw?: string;
  member?: string;
}) {
  const desk = await requireDesk();
  if (!desk.allowed) return null;
  const db = createServiceClient();
  if (!db) return null;
  const { data } = await db
    .from("audit_events")
    .select("id, at, actor_role, metadata")
    .eq("entity_type", "profile")
    .eq("entity_id", profileId)
    .eq("action", "profile.change")
    .order("at", { ascending: false })
    .limit(400);
  const lines = ((data ?? []) as LogRow[]).flatMap((row) => {
    const changes = Array.isArray(row.metadata?.changes) ? row.metadata.changes : [];
    const who = row.metadata?.by === "staff" || row.actor_role === "service" || row.actor_role === "admin" ? "Staff" : "Member";
    return changes
      .filter((item) => item.field)
      .map((item, index) => ({
        id: `${row.id}-${index}`,
        at: row.at,
        who,
        field: item.field || "Field",
        from: item.from && item.from !== "—" ? item.from : "Empty",
        to: item.to && item.to !== "—" ? item.to : "Empty",
      }));
  });
  const page = deskPage(pageRaw);
  const start = (page - 1) * PAGE;
  const shown = lines.slice(start, start + PAGE);
  return (
    <section className="profile-log" aria-label="Change log">
      <header className="profile-log-head">
        <div>
          <p>Staff</p>
          <h2>Change log{member ? ` · ${member}` : ""}</h2>
        </div>
        <span>{lines.length} changes</span>
      </header>
      {shown.length ? (
        <table className="profile-log-table">
          <thead>
            <tr>
              <th>When</th>
              <th>By</th>
              <th>Field</th>
              <th>Previous</th>
              <th>Updated</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((line) => (
              <tr key={line.id}>
                <td>{formatIstDateTime(String(line.at))}</td>
                <td>{line.who}</td>
                <td>{line.field}</td>
                <td>{line.from}</td>
                <td>{line.to}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="profile-log-empty">No field changes recorded yet. The next edit shows the previous value and the new value here.</p>
      )}
      <DeskPager
        path="/desk/people"
        page={page}
        count={lines.length}
        size={PAGE}
        param="cpage"
        extra={{ open: profileId, peek: "changes" }}
      />
    </section>
  );
}
