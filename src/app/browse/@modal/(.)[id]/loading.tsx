import { ProfilePeek } from "@/app/browse/profile-peek";
import { ProfilePeekSkeleton } from "@/app/browse/profile-peek-skeleton";

/** Soft-nav wait: overlay appears immediately so Discover does not feel stuck. */
export default function BrowseProfilePeekLoading() {
  return (
    <ProfilePeek>
      <ProfilePeekSkeleton />
    </ProfilePeek>
  );
}
