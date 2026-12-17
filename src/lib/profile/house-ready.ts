import type { SupabaseClient } from "@supabase/supabase-js";
import { extrasFromMedia, isMandatoryReadyFromRecord } from "@/lib/profile/completeness";
import { createServiceClient } from "@/lib/supabase/server";

/** Columns completeness needs — avoid select("*") on every interest/chat/contact gate. */
export const HOUSE_READY_SELECT =
  "id, status, subject_full_name, surname, profile_type, date_of_birth, current_city, native_country, current_country, height_cm, marital_status, qualification, occupation, about, community_id, prefer_not_community, subject_mobile, phone_otp_verified_at, is_complete";

export async function loadHouseReady(
  supabase: SupabaseClient,
  profileId: string,
  emailOtpVerified: boolean,
) {
  const [{ data: row }, { data: media }] = await Promise.all([
    (createServiceClient() ?? supabase).from("profiles").select(HOUSE_READY_SELECT).eq("id", profileId).maybeSingle(),
    supabase.from("media").select("kind, status").eq("profile_id", profileId),
  ]);
  if (!row) return null;
  const ready = isMandatoryReadyFromRecord(
    row as Record<string, unknown>,
    extrasFromMedia(media ?? [], emailOtpVerified),
  );
  if (Boolean(row.is_complete) !== ready) {
    await supabase.from("profiles").update({ is_complete: ready }).eq("id", profileId);
  }
  return {
    id: String(row.id),
    status: typeof row.status === "string" ? row.status : null,
    subject_full_name: typeof row.subject_full_name === "string" ? row.subject_full_name : null,
    ready,
    phoneVerified: Boolean(row.phone_otp_verified_at),
  };
}

export function viewerEmailVerified(me: { email?: string | null; email_otp_verified_at?: string | null }) {
  return Boolean(me.email_otp_verified_at || me.email);
}
