"use server";

import { ensureAppUser, getAuth } from "@/lib/auth/session";
import { writeAudit } from "@/lib/desk/audit";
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
  const { data: mine, error: profileError } = await supabase.from("profiles").select("id, status").eq("id", id).eq("created_by", me.id).maybeSingle();
  if (profileError) return { ok: false, error: "Could not load this profile. Try again." };
  if (!mine) return { ok: false, error: "This profile is not yours." };
  if (mine.status === "banned") return { ok: false, error: "This profile is already closed." };
  if (mine.status === "married") return { ok: true };

  let partnerId: string | null = null;
  if (code) {
    const invalidPartner = { ok: false, error: "Use the member ID of a profile you have an accepted interest with." } as const;
    const { data: partner, error: partnerError } = await db.from("profiles").select("id").eq("member_code", code).maybeSingle();
    if (partnerError) return { ok: false, error: "Could not check the other member ID. Try again." };
    if (!partner || partner.id === id) return invalidPartner;
    const { data: link, error: interestError } = await db
      .from("interests")
      .select("id, status")
      .or(`and(from_profile_id.eq.${id},to_profile_id.eq.${partner.id}),and(from_profile_id.eq.${partner.id},to_profile_id.eq.${id})`)
      .eq("status", "accepted")
      .limit(1);
    if (interestError) return { ok: false, error: "Could not check the accepted interest. Try again." };
    if (!link?.length) return invalidPartner;
    partnerId = String(partner.id);
  }

  const now = new Date().toISOString();
  const saved = await supabase
    .from("profiles")
    .update({
      status: "married",
      marriage_note: note || null,
      marriage_source: source || null,
      marriage_partner_id: partnerId,
      marriage_fixed_at: now,
    })
    .eq("id", id)
    .eq("created_by", me.id)
    .eq("status", mine.status)
    .select("id")
    .maybeSingle();
  if (saved.error || !saved.data) return { ok: false, error: "Could not save this. Try again." };
  await writeAudit({
    actorUserId: me.id,
    actorRole: me.role,
    action: "profile.status",
    entityType: "profile",
    entityId: id,
    metadata: {
      by: "member",
      status: "married",
      from: mine.status,
      partner: partnerId,
      source: source || null,
    },
  });
  revalidatePath("/app/settings/closing");
  revalidatePath("/app/settings");
  revalidatePath("/app");
  revalidatePath("/app/account");
  revalidatePath("/app/shortlist");
  revalidatePath("/browse");
  revalidatePath(`/browse/${id}`);
  revalidatePath("/");
  revalidatePath("/desk/people");
  revalidatePath("/desk/audit");
  return { ok: true };
}
