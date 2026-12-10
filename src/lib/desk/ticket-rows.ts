import type { SupabaseClient } from "@supabase/supabase-js";
import { readNoteBody, readNoteStatus, type TicketNote, type TicketReply } from "@/lib/desk/tickets";

const BASE = "id, name, city, status, created_at, message, email, mobile, enquiry_type";
const LEGACY = `${BASE}, resolution, assigned_to, due_at`;
const WITH_OWNER = `${LEGACY}, owner_verified`;
const FULL = `${WITH_OWNER}, profile_id, profile_name, profile_code`;

type Db = Pick<SupabaseClient, "from">;

export type DeskTicketRow = {
  id: string;
  name: string;
  city?: string | null;
  status?: string | null;
  created_at?: string | null;
  message?: string | null;
  email?: string | null;
  mobile?: string | null;
  enquiry_type?: string | null;
  resolution?: string | null;
  assigned_to?: string | null;
  due_at?: string | null;
  assigned_name?: string | null;
  owner_verified?: boolean;
  profile_id?: string | null;
  profile_name?: string | null;
  profile_code?: string | null;
};

function missingColumn(error: { code?: string } | null) {
  return error?.code === "42703" || error?.code === "PGRST204";
}

export async function fetchDeskTickets(
  supabase: Db,
  from = 0,
  to = 19,
  status = "",
  oldest = false,
): Promise<{ rows: DeskTicketRow[]; count: number }> {
  function list(cols: string) {
    const query = supabase.from("tickets").select(cols, { count: "exact" })
      .order("created_at", { ascending: oldest }).order("id", { ascending: oldest });
    if (status === "new") return query.or("status.eq.new,status.is.null");
    return status ? query.eq("status", status) : query;
  }
  let listed = await list(FULL).range(from, to);
  if (missingColumn(listed.error)) listed = await list(WITH_OWNER).range(from, to);
  if (missingColumn(listed.error)) listed = await list(LEGACY).range(from, to);
  if (missingColumn(listed.error)) listed = await list(BASE).range(from, to);
  if (listed.error) throw new Error(listed.error.message);
  return { rows: (listed.data ?? []) as unknown as DeskTicketRow[], count: listed.count ?? 0 };
}

export async function fetchDeskTicket(supabase: Db, id: string): Promise<DeskTicketRow | null> {
  const get = (cols: string) => supabase.from("tickets").select(cols).eq("id", id).maybeSingle();
  let row = await get(FULL);
  if (missingColumn(row.error)) row = await get(WITH_OWNER);
  if (missingColumn(row.error)) row = await get(LEGACY);
  if (missingColumn(row.error)) row = await get(BASE);
  if (row.error) throw new Error(row.error.message);
  return (row.data as DeskTicketRow | null) ?? null;
}

async function fetchHistory<T>(supabase: Db, table: string, columns: string, ticketId: string): Promise<T[]> {
  const size = 200;
  const rows: T[] = [];
  for (let from = 0; ; from += size) {
    const { data, error } = await supabase.from(table).select(columns).eq("ticket_id", ticketId)
      .order("created_at").order("id").range(from, from + size - 1);
    if (error) throw new Error(error.message);
    rows.push(...((data ?? []) as T[]));
    if ((data?.length ?? 0) < size) return rows;
  }
}

export async function fetchTicketReplies(supabase: Db, id: string) {
  return fetchHistory<TicketReply>(supabase, "ticket_replies", "id, body, created_at, sender", id);
}

export async function fetchTicketNotes(supabase: Db, id: string) {
  const rows = await fetchHistory<TicketNote>(supabase, "ticket_notes", "id, ticket_id, body, created_at, created_by, ticket_status", id);
  const actorIds = [
    ...new Set(
      rows
        .map((row: { created_by?: string | null }) => row.created_by)
        .filter((id: unknown): id is string => Boolean(id)),
    ),
  ];
  const people = actorIds.length
    ? ((await supabase.from("app_users").select("id, display_name, email, role").in("id", actorIds)).data ?? [])
    : [];
  const byId = new Map(
    (people as { id: string; display_name?: string | null; email?: string | null; role?: string | null }[]).map((row) => [
      row.id,
      row,
    ]),
  );
  return rows.map((row: TicketNote & { created_by?: string | null }) => {
    const actor = row.created_by ? byId.get(row.created_by) : undefined;
    return {
      ...row,
      body: readNoteBody(row.body),
      ticket_status: readNoteStatus(row),
      actor_name: actor?.display_name || actor?.email || null,
      actor_role: actor?.role ?? null,
    } as TicketNote;
  });
}

export function ticketPreview(message: unknown, max = 88): string {
  const text = String(message ?? "").replace(/\s+/g, " ").trim();
  if (!text) return "No message";
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}
