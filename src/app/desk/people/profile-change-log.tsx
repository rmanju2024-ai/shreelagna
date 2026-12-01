import { requireDesk } from "@/lib/desk/access";
import { formatIstDateTime } from "@/lib/time/ist";
import { createServiceClient } from "@/lib/supabase/server";

type Change = { field?: string; from?: string; to?: string };
type LogRow = {
  id: number;
  at: string;
  action: string;
  actor_role?: string | null;
  metadata?: { by?: string; status?: string; decision?: string; kind?: string; changes?: Change[] } | null;
};

const STATUS: Record<string, string> = {
  active: "Live",
  hidden: "Hidden",
  on_hold: "Paused",
  draft: "Draft",
  pending_review: "In review",
  married: "Married",
  banned: "Closed",
};

function mediaWord(kind?: string) {
  if (kind === "video") return "Video";
  if (kind === "audio") return "Voice";
  return "Photo";
}

function decisionWord(decision?: string) {
  if (decision === "approved") return "Approved";
  if (decision === "rejected") return "Rejected";
  if (decision === "pending") return "Kept on hold";
  return decision || "Reviewed";
}

export async function ProfileChangeLog({ profileId }: { profileId: string }) {
  const desk = await requireDesk();
  if (!desk.allowed) return null;
  const db = createServiceClient();
  if (!db) return null;
  const [profileEvents, mediaEvents] = await Promise.all([
    db
      .from("audit_events")
      .select("id, at, action, actor_role, metadata")
      .eq("entity_type", "profile")
      .eq("entity_id", profileId)
      .in("action", ["profile.change", "profile.create", "profile.submit", "profile.status"])
      .order("at", { ascending: false })
      .limit(40),
    db
      .from("audit_events")
      .select("id, at, action, actor_role, metadata")
      .eq("entity_type", "media")
      .eq("action", "media.review")
      .contains("metadata", { profile: profileId })
      .order("at", { ascending: false })
      .limit(20),
  ]);
  const rows = ([...(profileEvents.data ?? []), ...(mediaEvents.data ?? [])] as LogRow[]).sort(
    (a, b) => String(b.at).localeCompare(String(a.at)),
  );
  return (
    <section className="profile-log" aria-label="Change log">
      <header className="profile-log-head">
        <p>Staff</p>
        <h2>Change log</h2>
        <span>{rows.length ? `${rows.length} recorded` : "Waiting"}</span>
      </header>
      {rows.length ? (
        <ol className="profile-log-list">
          {rows.map((row) => {
            const meta = row.metadata ?? {};
            const changes = Array.isArray(meta.changes) ? meta.changes : [];
            const title =
              row.action === "profile.create"
                ? "Profile created"
                : row.action === "profile.submit"
                  ? "Sent for review"
                  : row.action === "profile.status"
                    ? `Status · ${STATUS[String(meta.status)] ?? String(meta.status || "Updated")}`
                    : row.action === "media.review"
                      ? `${mediaWord(meta.kind)} · ${decisionWord(meta.decision)}`
                      : changes.map((item) => item.field).filter(Boolean).join(" · ") || "Updated";
            const who = meta.by === "staff" || row.actor_role === "service" || row.actor_role === "admin" ? "Staff" : "Member";
            return (
              <li key={row.id}>
                <div className="profile-log-when">
                  <b>{formatIstDateTime(String(row.at))}</b>
                  <span>{who}</span>
                </div>
                <div className="profile-log-card">
                  <strong>{title}</strong>
                  {changes.length ? (
                    <ul>
                      {changes.map((item, index) => (
                        <li key={`${row.id}-${index}`}>
                          <em>{item.field}</em>
                          <span>{item.from || "—"}</span>
                          <span>{item.to || "—"}</span>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="profile-log-empty">No changes recorded yet. The next edit on this profile will appear here.</p>
      )}
    </section>
  );
}
