import { isMissingSafetyColumn, orderedProfilePair, type SafetyChatResult } from "@/lib/desk/safety-actions";
import type { createServiceClient } from "@/lib/supabase/server";
import { formatIstDateTime } from "@/lib/time/ist";

type Db = NonNullable<ReturnType<typeof createServiceClient>>;

export async function loadSafetyChat(db: Db, reporterId: string, reportedId: string): Promise<SafetyChatResult> {
  if (!reporterId || !reportedId) return { kind: "ready", chat: null };
  const [a, b] = orderedProfilePair(reporterId, reportedId);
  const { data: thread, error: threadError } = await db.from("threads").select("id, frozen").eq("profile_a", a).eq("profile_b", b).maybeSingle();
  if (threadError) return { kind: "error", frozen: null };
  if (!thread?.id) return { kind: "ready", chat: null };
  const frozen = Boolean(thread.frozen);
  const messages = (columns: string) => db
    .from("messages")
    .select(columns)
    .eq("thread_id", thread.id)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(8);
  const columns = "body, created_at, sender_profile_id";
  const full = await messages(`${columns}, deleted_at`);
  const notes = isMissingSafetyColumn(full.error, "deleted_at") ? await messages(columns) : full;
  if (notes.error) return { kind: "error", frozen };
  const rows = [...(notes.data ?? [])].reverse() as {
    created_at?: string;
    body?: string;
    deleted_at?: string | null;
    sender_profile_id?: string | null;
  }[];
  const senderIds = [...new Set(rows.map((row) => String(row.sender_profile_id ?? "")).filter(Boolean))];
  const { data: profiles, error: profileError } = senderIds.length
    ? await db.from("profiles").select("id, subject_full_name, member_code, profile_type").in("id", senderIds)
    : { data: [], error: null };
  if (profileError) return { kind: "error", frozen };
  const who = new Map<string, string>();
  for (const row of (profiles ?? []) as { id?: string; subject_full_name?: string; member_code?: string; profile_type?: string }[]) {
    const id = String(row.id ?? "");
    const name = String(row.subject_full_name ?? "").trim() || "Unnamed member";
    const kind = row.profile_type === "vara" ? "Groom" : row.profile_type === "vadhu" ? "Bride" : "";
    const role = id === reporterId ? "Raised the report" : id === reportedId ? "Was flagged" : "";
    const label = [name, row.member_code ? String(row.member_code) : "", kind, role].filter(Boolean).join(" · ");
    who.set(id, label);
  }
  return { kind: "ready", chat: {
    frozen,
    lines: rows.map((row) => ({
      at: row.created_at ? formatIstDateTime(String(row.created_at)) : "",
      who: who.get(String(row.sender_profile_id ?? "")) ?? "Unknown member",
      body: row.deleted_at ? "(removed by sender)" : String(row.body ?? ""),
    })),
  } };
}
