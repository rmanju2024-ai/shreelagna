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
