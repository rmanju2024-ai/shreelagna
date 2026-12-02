"use server";

import { getAuth, ensureAppUser } from "@/lib/auth/session";
import { createServiceClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

/** Short stamp of the notes on these profiles, so home can refresh when staff writes one. */
export async function expertNoteStamp(ids: string[]) {
  const { supabase, user } = await getAuth();
  if (!supabase || !user || !ids.length) return "";
  const me = await ensureAppUser(supabase, user);
  if (!me) return "";
  const db = createServiceClient() ?? supabase;
  const { data } = await db.from("profiles").select("id, trust_review_note").in("id", ids).eq("created_by", me.id);
  return (data ?? [])
    .map((row) => `${row.id}:${String(row.trust_review_note ?? "").trim()}`)
    .sort()
    .join("|");
}

/** Drop the current expert note from the home notice. The alert already stored stays. */
export async function clearExpertNote(formData: FormData) {
  const { supabase, user } = await getAuth();
  if (!supabase || !user) return;
  const me = await ensureAppUser(supabase, user);
  if (!me) return;
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  const db = createServiceClient() ?? supabase;
  await db.from("profiles").update({ trust_review_note: null }).eq("id", id).eq("created_by", me.id);
  revalidatePath("/");
  revalidatePath("/app/alerts");
}
