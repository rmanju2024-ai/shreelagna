import { orderedProfilePair } from "@/lib/desk/safety-actions";
import { formatIstDateTime } from "@/lib/time/ist";

type Db = { from: (table: string) => any };

export async function loadSafetyChat(db: Db, reporterId: string, reportedId: string) {
  if (!reporterId || !reportedId) return null;
  const [a, b] = orderedProfilePair(reporterId, reportedId);
  const { data: thread } = await db.from("threads").select("id, frozen").eq("profile_a", a).eq("profile_b", b).maybeSingle();
  if (!thread?.id) return null;
  const { data: notes } = await db
    .from("messages")
    .select("id, body, created_at, deleted_at, sender_profile_id")
    .eq("thread_id", thread.id)
    .order("created_at", { ascending: false })
    .limit(8);
  const rows = [...(notes ?? [])].reverse() as {
    created_at?: string;
    body?: string;
    deleted_at?: string | null;
    sender_profile_id?: string | null;
  }[];
  const senderIds = [...new Set(rows.map((row) => String(row.sender_profile_id ?? "")).filter(Boolean))];
  const { data: profiles } = senderIds.length
    ? await db.from("profiles").select("id, subject_full_name, member_code, profile_type").in("id", senderIds)
    : { data: [] as { id?: string; subject_full_name?: string; member_code?: string; profile_type?: string }[] };
  const who = new Map<string, string>();
  for (const row of (profiles ?? []) as { id?: string; subject_full_name?: string; member_code?: string; profile_type?: string }[]) {
    const id = String(row.id ?? "");
    const name = String(row.subject_full_name ?? "").trim() || "Unnamed member";
    const kind = row.profile_type === "vara" ? "Groom" : row.profile_type === "vadhu" ? "Bride" : "";
    const role = id === reporterId ? "Raised the report" : id === reportedId ? "Was flagged" : "";
    const label = [name, row.member_code ? String(row.member_code) : "", kind, role].filter(Boolean).join(" · ");
    who.set(id, label);
  }
  return {
    frozen: Boolean(thread.frozen),
    lines: rows.map((row) => ({
      at: row.created_at ? formatIstDateTime(String(row.created_at)) : "",
      who: who.get(String(row.sender_profile_id ?? "")) ?? "Unknown member",
      body: row.deleted_at ? "(removed by sender)" : String(row.body ?? ""),
    })),
  };
}

export async function SafetyThreadPeek({
  db,
  reporterId,
  reportedId,
}: {
  db: Db;
  reporterId: string;
  reportedId: string;
}) {
  if (!reporterId || !reportedId) return null;
  const [a, b] = orderedProfilePair(reporterId, reportedId);
  const { data: thread } = await db
    .from("threads")
    .select("id, frozen")
    .eq("profile_a", a)
    .eq("profile_b", b)
    .maybeSingle();
  if (!thread?.id) {
    return <p className="desk-ticket-meta">No salon thread between these two profiles.</p>;
  }
  const { data: notes } = await db
    .from("messages")
    .select("id, body, created_at, sender_profile_id, deleted_at")
    .eq("thread_id", thread.id)
    .order("created_at", { ascending: false })
    .limit(12);
  return (
    <details className="desk-thread-peek">
      <summary>Chat investigation {thread.frozen ? "(frozen)" : ""}</summary>
      <ol>
        {(notes ?? []).slice().reverse().map((row: { id: string; body?: string; created_at?: string; deleted_at?: string | null }) => (
          <li key={row.id}>
            <time>{row.created_at ? formatIstDateTime(String(row.created_at)) : ""}</time>
            <p>{row.deleted_at ? "(removed by sender)" : String(row.body ?? "")}</p>
          </li>
        ))}
      </ol>
    </details>
  );
}
