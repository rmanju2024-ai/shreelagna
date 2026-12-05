import { CONTACT_TOPICS, contactTopic } from "@/lib/desk/contact-topics";

export const TICKET_STATUSES = ["new", "in_progress", "on_hold", "done"] as const;

export type TicketStatus = (typeof TICKET_STATUSES)[number];

export const TICKET_RESOLUTION_MAX = 2000;

export function parseTicketStatus(raw: unknown): TicketStatus | null {
  const value = String(raw ?? "").trim();
  return TICKET_STATUSES.includes(value as TicketStatus) ? (value as TicketStatus) : null;
}

export function ticketStatusLabel(status: string | null | undefined): string {
  if (status === "in_progress") return "In progress";
  if (status === "on_hold") return "On hold";
  if (status === "done") return "Closed";
  if (status === "new") return "New";
  return "New";
}

export function ticketStatusClass(status: string | null | undefined): string {
  if (status === "in_progress") return "is-busy";
  if (status === "on_hold") return "is-hold";
  if (status === "done") return "is-done";
  return "is-new";
}

export function trimTicketResolution(value: unknown): string | null {
  const text = String(value ?? "").replace(/\s+/g, " ").trim();
  if (!text) return null;
  return text.slice(0, TICKET_RESOLUTION_MAX);
}

const NOTE_STATUS_MARK = /^\[\[status:([a-z_]+)\]\]\s*/i;

export function stampNoteBody(body: string, status: string | null | undefined) {
  const clean = body.replace(NOTE_STATUS_MARK, "").trim();
  const code = parseTicketStatus(status);
  if (!code) return clean.slice(0, TICKET_RESOLUTION_MAX);
  return `[[status:${code}]] ${clean}`.slice(0, TICKET_RESOLUTION_MAX);
}

export function readNoteBody(body: string | null | undefined) {
  return String(body ?? "").replace(NOTE_STATUS_MARK, "").trim();
}

export function readNoteStatus(row: { body?: string | null; ticket_status?: string | null }) {
  return parseTicketStatus(row.ticket_status) ?? parseTicketStatus(String(row.body ?? "").match(NOTE_STATUS_MARK)?.[1]);
}

export type TicketNote = {
  id: string;
  ticket_id: string;
  body: string;
  created_at: string;
  created_by?: string | null;
  actor_name?: string | null;
  actor_role?: string | null;
  ticket_status?: string | null;
};

export type TicketReply = {
  id: string;
  created_at: string;
  sender: "member" | "staff";
  body: string;
};

export function notesByTicket(rows: TicketNote[]): Map<string, TicketNote[]> {
  const map = new Map<string, TicketNote[]>();
  for (const row of rows) {
    const list = map.get(row.ticket_id) ?? [];
    list.push(row);
    map.set(row.ticket_id, list);
  }
  return map;
}

export function isOpenTicket(status: string | null | undefined): boolean {
  return status !== "done";
}

export function ticketEnquiryLabel(type: string | null | undefined): string {
  if (type === "vadhu") return "Bride profile";
  if (type === "vara") return "Groom profile";
  return CONTACT_TOPICS[contactTopic(type ?? null)];
}

/** Family-facing status — never expose desk jargon. */
export function memberRequestStatus(status: string | null | undefined): { label: string; hint: string } {
  if (status === "in_progress") {
    return { label: "In review", hint: "Staff are looking into this." };
  }
  if (status === "on_hold") {
    return { label: "Paused", hint: "We may need a little more from you." };
  }
  if (status === "done") {
    return { label: "Resolved", hint: "This request is closed." };
  }
  return { label: "Received", hint: "Staff have your note." };
}

export function requestOutcomeLines(value: string | null | undefined): string[] {
  const text = String(value ?? "").replace(/\s+/g, " ").trim();
  if (!text) return [];
  return text
    .split(/\s+[—–]\s+/)
    .map((line) => line.trim())
    .filter(Boolean);
}

/** One saved comment per line: time, then the words. */
export function requestCommentEntries(value: string | null | undefined): { when: string; text: string }[] {
  const raw = String(value ?? "").trim();
  if (!raw) return [];
  return raw
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const cut = line.split(/\s+[—–]\s+/);
      if (cut.length < 2) return { when: "", text: line };
      return { when: cut[0].trim(), text: cut.slice(1).join(" — ").trim() };
    })
    .filter((entry) => entry.text);
}

export type MemberSupportRequest = {
  id: string;
  created_at: string;
  enquiry_type: string | null;
  message: string;
  status: string | null;
  replies: TicketReply[];
};
