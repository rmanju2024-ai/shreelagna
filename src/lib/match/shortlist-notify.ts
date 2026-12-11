import { isListedProfileStatus } from "@/lib/profile/visibility";

/** Whether the shortlisted profile's owner should receive an alert. */
export function shouldNotifyShortlistOwner(input: {
  ownerUserId: string | null | undefined;
  targetStatus: string | null | undefined;
  blocked: boolean;
}): boolean {
  if (!input.ownerUserId || input.blocked) return false;
  return isListedProfileStatus(input.targetStatus);
}
