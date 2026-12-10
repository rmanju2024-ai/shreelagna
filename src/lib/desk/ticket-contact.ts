import type { User } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";
import { displayFirstName } from "@/lib/profile/options";
import { resolveWorkingProfile } from "@/lib/profile/working-profile";

export type TicketContactDefaults = {
  /** Prefill for the form "Your name" — account contact, not the match profile. */
  contactName: string;
  email: string;
};

export type TicketProfileStamp = {
  profile_id: string;
  profile_name: string | null;
  profile_code: string | null;
};

function cleanName(value: string | null | undefined): string {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

/** Account / Google name first — never swap in the bridal/groom profile name here. */
export function ticketContactName(opts: {
  displayName?: string | null;
  email?: string | null;
  userMetadataName?: string | null;
}): string {
  const fromAccount = cleanName(opts.displayName) || cleanName(opts.userMetadataName);
  if (fromAccount) return fromAccount.slice(0, 80);
  const local = cleanName(opts.email).split("@")[0];
  return local ? local.slice(0, 80) : "";
}

/** Prefill hint when account name is thin — first name of the working profile only as last resort. */
export function contactNameFallbackFromProfile(subjectFullName: string | null | undefined): string {
  const full = cleanName(subjectFullName);
  if (!full) return "";
  const first = displayFirstName(full);
  return first === "Member" ? "" : first.slice(0, 80);
}

export function ticketProfileLabel(opts: {
  profile_name?: string | null;
  profile_code?: string | null;
}): string | null {
  const name = cleanName(opts.profile_name);
  const code = cleanName(opts.profile_code);
  if (name && code) return `${name} · ${code}`;
  return name || code || null;
}

/** Working profile snapshot for Desk — separate from the contact name on the ticket. */
export async function resolveTicketProfileStamp(
  supabase: SupabaseClient,
  me: { id: string; active_profile_id?: string | null },
): Promise<TicketProfileStamp | null> {
  const resolved = await resolveWorkingProfile(supabase, me);
  if (!resolved.ok) return null;
  const row = resolved.listed.find((item) => item.id === resolved.id);
  if (!row) return null;
  const profileName = cleanName(row.subject_full_name) || null;
  return {
    profile_id: row.id,
    // Trigger also rewrites these from profiles; send them so Desk still works if the trigger is late.
    profile_name: profileName,
    profile_code: cleanName(row.member_code) || null,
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
