import { readNoteBody, readNoteStatus, type TicketNote } from "@/lib/desk/tickets";

const LIST = "id, name, city, status, created_at, message, email, mobile, enquiry_type, resolution, assigned_to, due_at";
const FULL =
  "id, name, city, status, created_at, message, email, mobile, enquiry_type, resolution, assigned_to, due_at";
const BASIC = "id, name, city, status, created_at, message, email, mobile, enquiry_type";

type Db = { from: (table: string) => any };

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
};

export async function fetchDeskTickets(
  supabase: Db,
  from = 0,
  to = 19,
  status = "",
  oldest = false,
): Promise<{ rows: DeskTicketRow[]; count: number }> {
  const list = () => {
    const query = supabase.from("tickets").select(LIST, { count: "exact" }).order("created_at", { ascending: oldest });
    if (status === "new") return query.or("status.eq.new,status.is.null");
    return status ? query.eq("status", status) : query;
  };
  const basic = () => {
    const query = supabase.from("tickets").select(BASIC, { count: "exact" }).order("created_at", { ascending: oldest });
    if (status === "new") return query.or("status.eq.new,status.is.null");
    return status ? query.eq("status", status) : query;
  };
  const listed = await list().range(from, to);
  if (listed.error) {
    const retry = await basic().range(from, to);
    return { rows: (retry.data ?? []) as DeskTicketRow[], count: retry.count ?? 0 };
  }
  return { rows: (listed.data ?? []) as DeskTicketRow[], count: listed.count ?? 0 };
}

export async function fetchDeskTicket(supabase: Db, id: string) {
  const row = await supabase.from("tickets").select(FULL).eq("id", id).maybeSingle();
  if (row.error) {
    const retry = await supabase.from("tickets").select(BASIC).eq("id", id).maybeSingle();
    return retry.data;
  }
  return row.data;
}

export async function fetchTicketNotes(supabase: Db, ids: string[]) {
  if (!ids.length) return [] as TicketNote[];
  const selects = [
    "id, ticket_id, body, created_at, created_by, ticket_status",
    "id, ticket_id, body, created_at, created_by",
    "id, ticket_id, body, created_at",
  ];
  let rows: TicketNote[] = [];
  for (const cols of selects) {
    const listed = await supabase.from("ticket_notes").select(cols).in("ticket_id", ids).order("created_at");
    if (!listed.error) {
      rows = (listed.data ?? []) as TicketNote[];
      break;
    }
  }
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
