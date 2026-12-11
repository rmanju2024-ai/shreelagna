import { noticeProfileListed } from "@/lib/notify/house-notice";

/**
 * Alert the shortlisted member's own account (their profile), for any house
 * status — live, under review, draft, hold, paused — unless banned/deleted or blocked.
 */
export function shouldNotifyShortlistOwner(input: {
  ownerUserId: string | null | undefined;
  targetStatus: string | null | undefined;
  blocked: boolean;
}): boolean {
  if (!input.ownerUserId || input.blocked) return false;
  return noticeProfileListed(input.targetStatus);
}
