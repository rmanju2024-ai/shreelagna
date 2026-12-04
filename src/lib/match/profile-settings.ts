import { asStringList } from "@/lib/profile/multi-values";

export type ContactReleaseMode = "sent_interest" | "accepted_interest" | "never";

export type ProfileSettings = {
  hideLastSeen: boolean;
  hidePhotoUntilAccept: boolean;
  hideDetailsUntilAccept: boolean;
  contactReleaseMode: ContactReleaseMode;
  notifyProfileViews: boolean;
  hideFromCommunities: string[];
  hideFromCities: string[];
  notifyInterest: boolean;
  notifyMatchEmail: boolean;
  notifyWhatsapp: boolean;
  paused: boolean;
};

export function parseContactReleaseMode(value: unknown): ContactReleaseMode {
  if (value === "accepted_interest" || value === "never" || value === "sent_interest") return value;
  return "sent_interest";
}

/** Whether this viewer may see the other family's mobile and email. */
export function contactMayRelease(
  mode: unknown,
  input: { sentByMe?: boolean; accepted?: boolean; received?: boolean },
): boolean {
  const parsed = parseContactReleaseMode(mode);
  if (parsed === "never") return false;
  if (parsed === "accepted_interest") return Boolean(input.accepted);
  return Boolean(input.sentByMe || input.accepted || input.received);
}

export function flagOn(value: unknown, fallback = true): boolean {
  if (value === false || value === 0 || value === "false" || value === "0") return false;
  if (value === true || value === 1 || value === "true" || value === "on") return true;
  return fallback;
}

export function readProfileSettings(
  profile: Record<string, unknown> | null | undefined,
  account?: Record<string, unknown> | null,
): ProfileSettings {
  const status = typeof profile?.status === "string" ? profile.status : "active";
  return {
    hideLastSeen: flagOn(profile?.hide_last_seen, false),
    hidePhotoUntilAccept: flagOn(profile?.hide_photo_until_accept, true),
    hideDetailsUntilAccept: flagOn(profile?.hide_details_until_accept, false),
    contactReleaseMode: parseContactReleaseMode(profile?.contact_release_mode),
    notifyProfileViews: flagOn(profile?.notify_profile_views, true),
    hideFromCommunities: asStringList(profile?.hide_from_communities),
    hideFromCities: asStringList(profile?.hide_from_cities),
    notifyInterest: flagOn(profile?.notify_interest, true),
    notifyMatchEmail: flagOn(account?.notify_match_email, true),
    notifyWhatsapp: flagOn(account?.notify_whatsapp, true),
    paused: status === "hidden",
  };
}

/** Interest always reaches Alerts. Device alerts is the only on or off for a banner. */
export function canAlertInterest(_profile?: { notify_interest?: unknown } | null): boolean {
  return true;
}

export function canAlertProfileView(profile: { notify_profile_views?: unknown } | null | undefined): boolean {
  return flagOn(profile?.notify_profile_views, true);
}

function postedList(form: { getAll: (name: string) => FormDataEntryValue[] }, name: string): string[] {
  return [...new Set(form.getAll(name).map(String).map((item) => item.trim()).filter(Boolean))];
}

/** What Save settings writes. Interest has no switch: it always reaches Alerts. */
export function settingsPayloadFromForm(
  form: { get: (name: string) => FormDataEntryValue | null; getAll: (name: string) => FormDataEntryValue[] },
  status: string,
): Record<string, unknown> {
  const paused = form.get("pause_profile") === "on";
  const payload: Record<string, unknown> = {
    hide_last_seen: form.get("hide_last_seen") === "on",
    hide_photo_until_accept: form.get("hide_photo_until_accept") === "on",
    hide_details_until_accept: form.get("hide_details_until_accept") === "on",
    contact_release_mode: parseContactReleaseMode(form.get("contact_release_mode")),
    notify_profile_views: form.get("notify_profile_views") === "on",
    hide_from_communities: postedList(form, "hide_from_communities"),
    hide_from_cities: postedList(form, "hide_from_cities"),
  };
  // Pause is the only settings choice that may change listing status, and only between live and paused.
  // In review, on hold, draft, marriage fixed, and closed stay with staff.
  if ((status === "active" || status === "hidden") && (paused || status === "hidden")) {
    payload.status = paused ? "hidden" : "active";
  }
  return payload;
}
