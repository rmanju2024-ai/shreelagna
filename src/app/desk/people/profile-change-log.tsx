import { ChangeLogRow } from "@/app/desk/people/change-log-row";
import { DeskPager } from "@/app/desk/desk-pager";
import { requireDesk } from "@/lib/desk/access";
import { deskPage } from "@/lib/desk/pager";
import { expandStoredChange } from "@/lib/profile/change-log";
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
const MEDIA_FIELDS = new Set(["Video", "Photo", "Voice", "Introduction"]);

function smoothMediaLines<T extends { at: string; who: string; field: string; from: string; to: string }>(lines: T[]) {
  const out: T[] = [];
  for (const line of lines) {
    if (line.from === line.to) continue;
    const newer = out[out.length - 1];
    const close = newer && Math.abs(new Date(newer.at).getTime() - new Date(line.at).getTime()) < 3 * 60 * 1000;
    if (newer && close && newer.who === line.who && MEDIA_FIELDS.has(line.field) && newer.field === line.field) {
      const replaced = (newer.to === "Added" || newer.to === "Replaced") && line.to === "Removed";
      if (replaced) {
        newer.from = "Previous";
        newer.to = "Replaced";
        continue;
      }
      if (newer.from === line.from && newer.to === line.to) continue;
    }
    if (line.field === "Introduction" && line.from === line.to) continue;
    out.push(line);
  }
  return out;
}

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
    const expandedRows = changes
      .filter((item) => item.field)
      .flatMap((item, index) => {
        const expanded = expandStoredChange(item.field || "", item.from || "", item.to || "");
        return expanded
          .filter((part) => part.from !== part.to)
          .map((part, partIndex) => ({
            id: `${row.id}-${index}-${partIndex}`,
            at: row.at,
            who,
            field: part.field || "Field",
            from: part.from && part.from !== "—" ? part.from : "Empty",
            to: part.to && part.to !== "—" ? part.to : "Empty",
          }));
      });
    // Drop exact duplicate lines from one audit event (legacy singular + list doubles).
    const seen = new Set<string>();
    return expandedRows.filter((line) => {
      const key = `${line.field}|${line.from}|${line.to}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  });
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const faithIds = [...new Set(lines.flatMap((line) => [line.from, line.to]).filter((value) => uuid.test(value)))];
  const names = new Map<string, string>();
  if (faithIds.length) {
    const [religions, communities] = await Promise.all([
      db.from("religions").select("id, name").in("id", faithIds),
      db.from("communities").select("id, name").in("id", faithIds),
    ]);
    for (const row of religions.data ?? []) names.set(String(row.id), String(row.name));
    for (const row of communities.data ?? []) names.set(String(row.id), String(row.name));
  }
  const known = new Map<string, string>();
  for (const line of [...lines].reverse()) {
    const earlier = known.get(line.field);
    if ((line.from === "Empty" || line.from === "—") && earlier) line.from = earlier;
    if (line.to && line.to !== "Empty" && line.to !== "—") known.set(line.field, line.to);
  }
  const smoothed = smoothMediaLines(lines);
  const page = deskPage(pageRaw);
  const start = (page - 1) * PAGE;
  const shown = smoothed.slice(start, start + PAGE);
  return (
    <section className="profile-log" aria-label="Change log">
      <header className="profile-log-head">
        <div>
          <p>Field history</p>
          <h2>Change log{member ? ` · ${member}` : ""}</h2>
        </div>
          <span>{smoothed.length} changes</span>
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
              <ChangeLogRow
                key={line.id}
                when={formatIstDateTime(String(line.at))}
                who={line.who}
                field={line.field === "religion id" ? "Religion" : line.field === "community id" ? "Community" : line.field}
                from={names.get(line.from) ?? line.from}
                to={names.get(line.to) ?? line.to}
              />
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
