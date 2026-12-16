import { ProfilePeekSkeleton } from "@/app/browse/profile-peek-skeleton";
import { InnerShell as PageShell } from "@/components/chrome-layout";

/** Holds the profile's space while it loads, so the page does not jump when content arrives. */
export default function MemberProfileLoading() {
  return (
    <PageShell full>
      <ProfilePeekSkeleton />
    </PageShell>
  );
}
