"use server";

import { requireDesk } from "@/lib/desk/access";
import { writeAudit } from "@/lib/desk/audit";
import { parseTicketStatus } from "@/lib/desk/tickets";
import { refreshDesk } from "@/lib/desk/refresh";

function optionalText(value: FormDataEntryValue | null) {
  return typeof value === "string" ? value.trim() || null : null;
}

export async function saveTicketWork(formData: FormData): Promise<boolean> {
  const desk = await requireDesk("/desk/tickets");
  if (!desk.allowed) return false;
  const id = optionalText(formData.get("id"));
  const rawStatus = formData.get("status");
  const status = parseTicketStatus(rawStatus);
  const note = optionalText(formData.get("note"));
  const reply = optionalText(formData.get("reply"));
  if (!id || (rawStatus !== null && !status) || (!status && !note && !reply)) return false;

  const { data, error } = await desk.supabase.rpc("save_desk_ticket_work", {
    p_ticket_id: id,
    p_status: status,
    p_note: note,
    p_reply: reply,
  });
  if (error || data !== true) return false;

  await writeAudit({
    actorUserId: desk.me.id,
    actorRole: desk.me.role,
    action: status ? "ticket.status" : note ? "ticket.note" : "ticket.reply",
    entityType: "ticket",
    entityId: id,
    metadata: { status: status || undefined, note: Boolean(note), reply: Boolean(reply) },
  });
  refreshDesk(["/desk/tickets", `/desk/tickets/${id}`, "/desk/analytics", "/about", "/app/account"]);
  return true;
}
