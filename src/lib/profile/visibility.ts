export type ProfileType = "vadhu" | "vara";

export function oppositeType(type: ProfileType): ProfileType {
  return type === "vadhu" ? "vara" : "vadhu";
}

export function isPublicProfileStatus(status: string | null | undefined): boolean {
  return status === "active";
}

/** Discover and profile peek: live members, plus complete profiles still in house review. */
export function isListedProfileStatus(status: string | null | undefined): boolean {
  return status === "active" || status === "pending_review";
}

/** Own-profile gate: marriage fixed keeps the account, closes matching tools. */
export function isMarriageFixed(status: string | null | undefined): boolean {
  return status === "married";
}

/** Staff Closed listing (`banned` in DB) — house shut the profile for policy/safety. */
export function isStaffClosed(status: string | null | undefined): boolean {
  return status === "banned";
}

/**
 * Matching / privacy tools stay locked for Marriage fixed and staff Closed.
 * Pause (hidden) is separate — members can still match after they unpause.
 */
export function matchingToolsLocked(status: string | null | undefined): boolean {
  return isMarriageFixed(status) || isStaffClosed(status);
}

export type ListingLockKind = "married" | "closed";

export function listingLockKind(status: string | null | undefined): ListingLockKind | null {
  if (isMarriageFixed(status)) return "married";
  if (isStaffClosed(status)) return "closed";
  return null;
}

/**
 * Outbound chat / interest activity: draft, live, or self-hidden.
 * Profiles in house review (`pending_review`) stay browsable but cannot start new
 * requests or send chat until staff mark them live again.
 * House hold (on_hold) is excluded so messaging stays locked until staff release.
 */
export function canSearchFamilies(status: string | null | undefined): boolean {
  if (!status || status === "draft" || status === "active" || status === "hidden") {
    return true;
  }
  return false;
}

/** Discover list + open opposite cards. Includes on_hold / in-review so the feed never shows unopenable cards. */
export function canBrowseDiscover(status: string | null | undefined): boolean {
  return canSearchFamilies(status) || status === "on_hold" || status === "pending_review";
}

export function canViewProfile(args: {
  viewerType: ProfileType | null;
  viewerStatus?: string | null;
  targetType: ProfileType;
  targetStatus: string;
  isOwner: boolean;
  isStaff: boolean;
  linkedByInterest?: boolean;
  targetOwnerIsAdmin?: boolean;
  viewerIsAdmin?: boolean;
}): boolean {
  if (args.isOwner) return true;
  if (args.targetOwnerIsAdmin && !args.viewerIsAdmin) return false;
  if (args.isStaff) return true;
  // Marriage-fixed / Closed viewers stay out of other profiles — even past interest links.
  if (args.viewerStatus != null && matchingToolsLocked(args.viewerStatus)) return false;
  if (args.linkedByInterest && (isListedProfileStatus(args.targetStatus) || args.targetStatus === "hidden")) {
    return true;
  }
  if (!isListedProfileStatus(args.targetStatus)) return false;
  if (args.viewerStatus != null && !canBrowseDiscover(args.viewerStatus)) return false;
  if (!args.viewerType) return false;
  return args.targetType === oppositeType(args.viewerType);
}

/**
 * Why Search cannot open this profile.
 * Draft / in-review / hold get honest status copy — reserve “gone” for removed or unknown rows.
 */
export type ProfileUnavailableReason =
  | "draft"
  | "review"
  | "on_hold"
  | "paused"
  | "married"
  | "closed"
  | "gone";

export function profileUnavailableReason(status: string | null | undefined): ProfileUnavailableReason {
  if (status === "draft") return "draft";
  if (status === "pending_review") return "review";
  if (status === "on_hold") return "on_hold";
  if (status === "hidden") return "paused";
  if (status === "married") return "married";
  if (status === "banned") return "closed";
  return "gone";
}

/**
 * When member RLS returns no row, decide whether to open via service read or show unavailable.
 * Listed in-review peers must stay openable (Discover already lists them).
 */
export function listedPeerOpenFallback(
  peekStatus: string | null | undefined,
): "service-open" | "unavailable" | "gone" {
  if (isListedProfileStatus(peekStatus)) return "service-open";
  if (peekStatus) return "unavailable";
  return "gone";
}

export function profileUnavailableCopy(reason: ProfileUnavailableReason): { title: string; body: string } {
  if (reason === "draft") {
    return {
      title: "Profile is still a draft",
      body: "This member is still finishing their profile. It is not open on Search yet.",
    };
  }
  if (reason === "review") {
    return {
      title: "Profile is in staff review",
      body: "Staff are checking this profile. It opens for families once it goes live.",
    };
  }
  if (reason === "on_hold") {
    return {
      title: "Profile is on hold",
      body: "Staff have put this profile on hold for now. It is not open on Search.",
    };
  }
  if (reason === "paused") {
    return {
      title: "Profile paused",
      body: "This member has paused their profile for now. They may return later.",
    };
  }
  if (reason === "married") {
    return {
      title: "Marriage fixed",
      body: "This profile is no longer open on Search.",
    };
  }
  if (reason === "closed") {
    return {
      title: "Profile closed",
      body: "Staff closed this profile. It is not open on Search.",
    };
  }
  return {
    title: "Profile not available",
    body: "This profile is no longer on MarriageConnect, or the link is not valid.",
  };
}

export type ListingLockSurface =
  | "home"
  | "discover"
  | "inbox"
  | "interests"
  | "chatClosed"
  | "chatWelcome"
  | "shortlist"
  | "safety"
  | "verification"
  | "blocked"
  | "profile"
  | "profileEdit"
  | "settings";

/** @deprecated Use ListingLockSurface */
export type MarriageFixedSurface = ListingLockSurface;

/** Account hub rows that no longer apply after matching tools lock. */
export const MATCHING_LOCKED_HIDDEN_ACCOUNT_HREFS = [
  "/app/shortlist",
  "/app/blocked",
  "/app/safety",
  "/app/verification",
] as const;

/** @deprecated Use MATCHING_LOCKED_HIDDEN_ACCOUNT_HREFS */
export const MARRIAGE_FIXED_HIDDEN_ACCOUNT_HREFS = MATCHING_LOCKED_HIDDEN_ACCOUNT_HREFS;

export function listingLockAccessCopy(kind: ListingLockKind): Record<"title" | ListingLockSurface, string> {
  if (kind === "closed") {
    return {
      title: "Closed",
      home: "Staff closed this profile. Matching is off — use Help & support if you need us.",
      discover: "Discover is closed for this profile.",
      inbox: "New chat is closed. Earlier chats stay readable.",
      interests: "Interests are closed for this profile.",
      chatClosed: "You can read this chat. Sending is closed.",
      chatWelcome: "Earlier chats stay readable. New chat is closed.",
      shortlist: "Shortlist is closed for this profile.",
      safety: "Safety tools are closed. Use Help & support if needed.",
      verification: "Verification is closed for this profile.",
      blocked: "Blocked list is closed for this profile.",
      profile: "Other profiles are closed for this profile.",
      profileEdit: "This profile is view only.",
      settings: "Privacy settings are view only.",
    };
  }
  return {
    title: "Marriage fixed",
    home: "Matching is closed for this profile. Account and your profile stay available.",
    discover: "Discover is closed for this profile.",
    inbox: "New chat is closed. Earlier chats stay readable.",
    interests: "Interests are closed for this profile.",
    chatClosed: "You can read this chat. Sending is closed.",
    chatWelcome: "Earlier chats stay readable. New chat is closed.",
    shortlist: "Shortlist is closed for this profile.",
    safety: "Safety tools are closed. Use Help & support if needed.",
    verification: "Verification is closed for this profile.",
    blocked: "Blocked list is closed for this profile.",
    profile: "Other profiles are closed for this profile.",
    profileEdit: "This profile is view only.",
    settings: "Privacy settings are view only.",
  };
}

export function marriageFixedAccessCopy(): Record<"title" | ListingLockSurface, string> {
  return listingLockAccessCopy("married");
}

export function workingProfileStatus(working: {
  id: string;
  listed?: Array<{ id: string; status?: string | null }> | null;
}): string | null {
  return working.listed?.find((row) => row.id === working.id)?.status ?? null;
}
