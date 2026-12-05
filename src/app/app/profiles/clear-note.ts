"use server";

import { getAuth, ensureAppUser } from "@/lib/auth/session";
import { createServiceClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";

type DismissState = { error: string } | null;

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

/** Acknowledge only what the member actually saw, leaving the alert history intact. */
export async function dismissHomeNotice(_previous: DismissState, formData: FormData): Promise<DismissState> {
  const id = z.guid().safeParse(formData.get("id"));
  const kind = formData.get("kind");
  const rawNote = formData.get("note");
  const note = typeof rawNote === "string" ? rawNote : "";
  if (!id.success || (kind !== "renewal" && kind !== "expert") ||
    (kind === "expert" && !note.trim())) {
    return { error: "This notice could not be identified. Reload Home and try again." };
  }

  const { supabase, user } = await getAuth();
  if (!supabase || !user) return { error: "Sign in again to dismiss this notice." };
  const result = kind === "renewal"
    ? await supabase.from("notices").update({ read_at: new Date().toISOString() })
        .eq("id", id.data).eq("user_id", user.id).eq("kind", "renewal_reminder").is("read_at", null)
        .select("id").maybeSingle()
    : await (createServiceClient() ?? supabase).from("profiles").update({ trust_review_note: null })
        .eq("id", id.data).eq("created_by", user.id).eq("trust_review_note", note)
        .select("id").maybeSingle();

  if (result.error) return { error: "Couldn’t dismiss this notice. Please try again." };
  // Another tab may already have dismissed this item or staff may have updated the note.
  revalidatePath("/");
  revalidatePath("/app/alerts");
  return null;
}
