import { ProfilePeek } from "@/app/browse/profile-peek";
import { ProfilePeekSkeleton } from "@/app/browse/profile-peek-skeleton";
import { InnerShell as PageShell } from "@/components/chrome-layout";

/** Full-load wait for `/browse/[id]` — same popup as the soft open, so a profile only ever opens one way. */
export default function BrowseProfileLoading() {
  return (
    <PageShell>
      <ProfilePeek>
        <ProfilePeekSkeleton />
      </ProfilePeek>
    </PageShell>
  );
}
