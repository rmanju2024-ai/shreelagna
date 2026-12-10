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
      body: "This member has paused their profile for now. It is not deleted — they may come back later.",
    };
  }
  if (reason === "married") {
    return {
      title: "Profile closed",
      body: "This member marked that they are married, so the profile is no longer open on Search.",
    };
  }
  return {
    title: "Profile not available",
    body: "This profile cannot be opened. It may have been removed, blocked, or is no longer on Search.",
  };
}
