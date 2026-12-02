"use server";

import { ensureAppUser, getAuth } from "@/lib/auth/session";
import { trimTicketResolution } from "@/lib/desk/tickets";
import { createServiceClient } from "@/lib/supabase/server";
import { formatIstDateTime } from "@/lib/time/ist";
import { revalidatePath } from "next/cache";

export async function addMemberRequestNote(formData: FormData) {
  const { supabase, user } = await getAuth();
  if (!supabase || !user) return false;
  const me = await ensureAppUser(supabase, user);
  if (!me) return false;
  const id = String(formData.get("id") ?? "").trim();
  const body = trimTicketResolution(formData.get("body"));
  if (!id || !body) return false;
  const db = createServiceClient() ?? supabase;
  const { data: ticket } = await db
    .from("tickets")
    .select("id, created_by, email, resolution")
    .eq("id", id)
    .maybeSingle();
  if (!ticket) return false;
  const email = String(user.email ?? "").trim().toLowerCase();
  const owns =
    String(ticket.created_by ?? "") === me.id ||
    (email && String(ticket.email ?? "").trim().toLowerCase() === email);
  if (!owns) return false;
  const prev = typeof ticket.resolution === "string" ? ticket.resolution.trim() : "";
  const line = `Member · ${formatIstDateTime(new Date())} — ${body}`;
  const next = prev ? `${prev}\n${line}` : line;
  const { error } = await db.from("tickets").update({ resolution: next.slice(0, 2000) }).eq("id", id);
  if (error) return false;
  await db.from("ticket_notes").insert({
    ticket_id: id,
    body: body,
    created_by: me.id,
  });
  revalidatePath("/about");
  return true;
}
