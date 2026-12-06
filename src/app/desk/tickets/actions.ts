"use server";

import { requireDesk } from "@/lib/desk/access";
import { writeAudit } from "@/lib/desk/audit";
import { parseTicketStatus } from "@/lib/desk/tickets";
import { refreshDesk } from "@/lib/desk/refresh";

function optionalText(value: FormDataEntryValue | null) {
  return typeof value === "string" ? value.trim() || null : null;
}

export async function saveTicketWork(
  formData: FormData,
): Promise<"saved" | "stale" | "unassigned" | "held" | "failed"> {
  const desk = await requireDesk("/desk/tickets");
  if (!desk.allowed) return "failed";
  const id = optionalText(formData.get("id"));
  const rawStatus = formData.get("status");
  const status = parseTicketStatus(rawStatus);
  const expected = parseTicketStatus(formData.get("expected_status"));
  const note = optionalText(formData.get("note"));
  const reply = optionalText(formData.get("reply"));
  if (!id || (rawStatus !== null && (!status || !expected)) || (!status && !note && !reply)) return "failed";

  const { data: owned, error: ownedError } = await desk.supabase
    .from("tickets")
    .select("assigned_to")
    .eq("id", id)
    .maybeSingle();
  if (ownedError || !owned) return "failed";
  if (!owned.assigned_to) return "unassigned";
  if (owned.assigned_to !== desk.me.id) return "held";

  const { data, error } = await desk.supabase.rpc("save_desk_ticket_work_versioned", {
    p_ticket_id: id,
    p_expected_status: expected,
    p_status: status,
    p_note: note,
    p_reply: reply,
  });
  if (error || data !== "saved") return data === "stale" ? "stale" : "failed";

  await writeAudit({
    actorUserId: desk.me.id,
    actorRole: desk.me.role,
    action: status ? "ticket.status" : note ? "ticket.note" : "ticket.reply",
    entityType: "ticket",
    entityId: id,
    metadata: { status: status || undefined, note: Boolean(note), reply: Boolean(reply) },
  });
  refreshDesk(["/desk/tickets", `/desk/tickets/${id}`, "/desk/analytics", "/about", "/app/account"]);
  return "saved";
}
