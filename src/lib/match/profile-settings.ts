import { asStringList } from "@/lib/profile/multi-values";

export type ContactReleaseMode = "sent_interest" | "accepted_interest" | "never";

export const PROFILE_SETTINGS_COLUMNS = [
  "hide_last_seen",
  "hide_photo_until_accept",
  "hide_details_until_accept",
  "contact_release_mode",
  "notify_profile_views",
  "hide_from_communities",
  "hide_from_cities",
] as const;

export type ProfileSettingsColumn = (typeof PROFILE_SETTINGS_COLUMNS)[number];
export type PauseStatus = "active" | "hidden";
export type SettingsSaveResult =
  | { kind: "saved"; status: string }
  | { kind: "error"; message: string };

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
  return isContactReleaseMode(value) ? value : "sent_interest";
}

function isContactReleaseMode(value: unknown): value is ContactReleaseMode {
  return value === "accepted_interest" || value === "never" || value === "sent_interest";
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

/**
 * Profile-view pushes/alerts only for live member listings.
 * Desk/admin logins park their profiles as hidden — those must not ring "viewed your profile".
 */
export function shouldDeliverProfileViewAlert(input: {
  notifyPref?: unknown;
  profileStatus?: string | null;
  ownerRole?: string | null;
}): boolean {
  if (input.ownerRole === "admin" || input.ownerRole === "service") return false;
  if (input.profileStatus !== "active") return false;
  return canAlertProfileView({ notify_profile_views: input.notifyPref });
}

function postedList(form: FormData, name: string): string[] {
  return [...new Set(form.getAll(name).filter((item) => typeof item === "string").map((item) => item.trim()).filter(Boolean))];
}

/** What Save settings writes. Interest has no switch: it always reaches Alerts. */
export function settingsPayloadFromForm(
  form: FormData,
  profile: Record<string, unknown>,
  privacyOnly = false,
): Partial<Record<ProfileSettingsColumn, boolean | string | string[]>> | null {
  const payload: Partial<Record<ProfileSettingsColumn, boolean | string | string[]>> = {};
  const columns = privacyOnly ? (["hide_last_seen", "hide_photo_until_accept"] as const) : PROFILE_SETTINGS_COLUMNS;
  for (const column of columns) {
    if (!Object.hasOwn(profile, column)) continue;
    if (column === "contact_release_mode") {
      const mode = form.get(column);
      if (!isContactReleaseMode(mode)) return null;
      payload[column] = mode;
    } else if (column === "hide_from_communities" || column === "hide_from_cities") {
      payload[column] = postedList(form, column);
    } else {
      payload[column] = form.get(column) === "on";
    }
  }
  return payload;
}

export function canPauseProfile(status: unknown): status is PauseStatus {
  return status === "active" || status === "hidden";
}

/** Unchanged or absent pause controls must not overwrite a newer listing status. */
export function settingsPauseChange(form: FormData, currentStatus: string): PauseStatus | "conflict" | null {
  const original = form.get("pause_status");
  if (!canPauseProfile(original)) return null;
  const requested = form.get("pause_profile") === "on" ? "hidden" : "active";
  if (requested === original || requested === currentStatus) return null;
  return currentStatus === original ? requested : "conflict";
}
