"use server";

import { getAuth } from "@/lib/auth/session";
import { refreshDesk } from "@/lib/desk/refresh";

export async function addMemberRequestNote(formData: FormData) {
  const { supabase, user } = await getAuth();
  if (!supabase || !user) return false;
  const id = String(formData.get("id") ?? "").trim();
  const rawBody = formData.get("body");
  const body = typeof rawBody === "string" ? rawBody.trim() : "";
  if (!id || !body) return false;
  const { data, error } = await supabase.rpc("reply_to_my_support_request", {
    p_ticket_id: id,
    p_body: body,
  });
  if (error || data !== true) return false;
  refreshDesk(["/about", "/desk/tickets", "/app/account"]);
  return true;
}
