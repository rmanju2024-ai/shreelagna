import type { User } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";
import { resolveWorkingProfile } from "@/lib/profile/working-profile";
import {
  cleanTicketName,
  contactNameFallbackFromProfile,
  ticketContactName,
  ticketProfileLabel,
  type TicketContactDefaults,
  type TicketProfileStamp,
} from "@/lib/desk/ticket-contact-label";

export type { TicketContactDefaults, TicketProfileStamp };
export {
  contactNameFallbackFromProfile,
  ticketContactName,
  ticketProfileLabel,
} from "@/lib/desk/ticket-contact-label";

/** Working profile snapshot for Desk — separate from the contact name on the ticket. */
export async function resolveTicketProfileStamp(
  supabase: SupabaseClient,
  me: { id: string; active_profile_id?: string | null },
): Promise<TicketProfileStamp | null> {
  const resolved = await resolveWorkingProfile(supabase, me);
  if (!resolved.ok) return null;
  const row = resolved.listed.find((item) => item.id === resolved.id);
  if (!row) return null;
  const profileName = cleanTicketName(row.subject_full_name) || null;
  return {
    profile_id: row.id,
    // Trigger also rewrites these from profiles; send them so Desk still works if the trigger is late.
    profile_name: profileName,
    profile_code: cleanTicketName(row.member_code) || null,
  };
}

export async function loadTicketContactDefaults(
  supabase: SupabaseClient,
  user: User,
  me: { id: string; display_name?: string | null; email?: string | null; active_profile_id?: string | null } | null,
): Promise<TicketContactDefaults & { profileLabel: string | null; profileStamp: TicketProfileStamp | null }> {
  const profileStamp = me ? await resolveTicketProfileStamp(supabase, me) : null;
  let contactName = ticketContactName({
    displayName: me?.display_name,
    email: me?.email ?? user.email,
    userMetadataName: typeof user.user_metadata?.full_name === "string" ? user.user_metadata.full_name : null,
  });
  // Last resort only: never prefer profile over a real account/Google name.
  if (!contactName) {
    contactName = contactNameFallbackFromProfile(profileStamp?.profile_name);
  }
  return {
    contactName,
    email: String(me?.email ?? user.email ?? "").trim(),
    profileLabel: ticketProfileLabel(profileStamp ?? {}),
    profileStamp,
  };
}
