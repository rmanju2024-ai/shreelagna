"use server";

import { ensureAppUser, getAuth } from "@/lib/auth/session";
import { createServiceClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

export type MarriageResult = { ok: true } | { ok: false; error: string };

export async function markMarriageFixed(_prev: MarriageResult, formData: FormData): Promise<MarriageResult> {
  const { supabase, user } = await getAuth();
  if (!supabase || !user) return { ok: false, error: "Sign in again." };
  const me = await ensureAppUser(supabase, user);
  if (!me) return { ok: false, error: "Sign in again." };
  const id = String(formData.get("profile_id") ?? "");
  const note = String(formData.get("note") ?? "").trim().slice(0, 500);
  const source = String(formData.get("source") ?? "").trim().slice(0, 80);
  const code = String(formData.get("partner_code") ?? "").trim().toUpperCase();
  const db = createServiceClient() ?? supabase;
  const { data: mine } = await db.from("profiles").select("id, status, created_by").eq("id", id).eq("created_by", me.id).maybeSingle();
  if (!mine) return { ok: false, error: "This profile is not yours." };
  if (mine.status === "banned") return { ok: false, error: "This profile is already closed." };

  let partnerId: string | null = null;
  if (code) {
    const { data: partner } = await db.from("profiles").select("id, status").eq("member_code", code).maybeSingle();
    if (!partner || partner.id === id) return { ok: false, error: "That member ID was not found." };
    const { data: link } = await db
      .from("interests")
      .select("id, status")
      .or(`and(from_profile_id.eq.${id},to_profile_id.eq.${partner.id}),and(from_profile_id.eq.${partner.id},to_profile_id.eq.${id})`)
      .eq("status", "accepted")
      .limit(1);
    if (!link?.length) return { ok: false, error: "Tag a member ID only after you have both accepted." };
    partnerId = String(partner.id);
  }

  const now = new Date().toISOString();
  const saved = await db
    .from("profiles")
    .update({
      status: "married",
      marriage_note: note || null,
      marriage_source: source || null,
      marriage_partner_id: partnerId,
      marriage_fixed_at: now,
    })
    .eq("id", id);
  if (saved.error) return { ok: false, error: "Could not save this. Try again." };
  if (partnerId) {
    await db
      .from("profiles")
      .update({ status: "married", marriage_partner_id: id, marriage_fixed_at: now })
      .eq("id", partnerId)
      .neq("status", "banned");
  }
  revalidatePath("/app/settings");
  revalidatePath("/browse");
  revalidatePath("/");
  return { ok: true };
}
