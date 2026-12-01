"use server";

import { getAuth, ensureAppUser } from "@/lib/auth/session";
import { createServiceClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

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
