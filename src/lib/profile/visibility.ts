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

/**
 * Chat / interest-side activity: draft, review, live, or self-hidden.
 * House hold (on_hold) is excluded so messaging stays locked until staff release.
 */
export function canSearchFamilies(status: string | null | undefined): boolean {
  if (!status || status === "draft" || status === "pending_review" || status === "active" || status === "hidden") {
    return true;
  }
  return false;
}

/** Discover list + open opposite cards. Includes on_hold so the feed never shows unopenable cards. */
export function canBrowseDiscover(status: string | null | undefined): boolean {
  return canSearchFamilies(status) || status === "on_hold";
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
  // Marriage-fixed viewers stay out of other profiles — even past interest links.
  if (args.viewerStatus != null && isMarriageFixed(args.viewerStatus)) return false;
  if (args.linkedByInterest && (isListedProfileStatus(args.targetStatus) || args.targetStatus === "hidden")) {
    return true;
  }
  if (!isListedProfileStatus(args.targetStatus)) return false;
  if (args.viewerStatus != null && !canBrowseDiscover(args.viewerStatus)) return false;
  if (!args.viewerType) return false;
  return args.targetType === oppositeType(args.viewerType);
}

/** Why Search cannot open this profile — keep pause distinct from deleted/married. */
export type ProfileUnavailableReason = "paused" | "married" | "gone";

export function profileUnavailableReason(status: string | null | undefined): ProfileUnavailableReason {
  if (status === "hidden") return "paused";
  if (status === "married") return "married";
  return "gone";
}

export function profileUnavailableCopy(reason: ProfileUnavailableReason): { title: string; body: string } {
  if (reason === "paused") {
    return {
      title: "Profile paused",
      body: "This member has paused their profile for now. They may return later.",
    };
  }
  if (reason === "married") {
    return {
      title: "Marriage fixed",
      body: "This member’s marriage is fixed, so the profile is no longer open on Search.",
    };
  }
  return {
    title: "Profile not available",
    body: "This profile cannot be opened. It may have been removed, blocked, or is no longer on Search.",
  };
}

export type MarriageFixedSurface =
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
  | "profile";

/** Account hub rows that no longer apply after Marriage fixed. */
export const MARRIAGE_FIXED_HIDDEN_ACCOUNT_HREFS = [
  "/app/shortlist",
  "/app/blocked",
  "/app/safety",
  "/app/verification",
] as const;

export function marriageFixedAccessCopy(): Record<"title" | MarriageFixedSurface, string> {
  return {
    title: "Marriage fixed",
    home: "Marriage is fixed for this profile. Matching tools stay closed. You can still use Account, open your own profile, and switch to another profile if you have one.",
    discover: "Marriage is fixed for this profile, so Discover is closed.",
    inbox: "Marriage is fixed for this profile, so new chat stays closed. You can still read earlier conversations.",
    interests: "Marriage is fixed for this profile, so Interests stay closed.",
    chatClosed: "Marriage is fixed for this profile. You can still read this chat; sending stays closed.",
    chatWelcome:
      "Marriage is fixed for this profile. Earlier conversations stay here to read; new chat stays closed.",
    shortlist: "Marriage is fixed for this profile, so Shortlist stays closed.",
    safety: "Marriage is fixed for this profile, so Safety centre matching tools stay closed. Use Help & support if you need staff.",
    verification: "Marriage is fixed for this profile, so Verification stays closed.",
    blocked: "Marriage is fixed for this profile, so blocked-profile management stays closed.",
    profile: "Marriage is fixed for this profile, so other member profiles stay closed.",
  };
}

export function workingProfileStatus(working: {
  id: string;
  listed?: Array<{ id: string; status?: string | null }> | null;
}): string | null {
  return working.listed?.find((row) => row.id === working.id)?.status ?? null;
}
