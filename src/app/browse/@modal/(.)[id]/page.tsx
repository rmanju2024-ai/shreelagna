import { BrowseProfileView, type BrowseProfileSearchParams } from "@/app/browse/browse-profile-view";
import { ProfilePeek } from "@/app/browse/profile-peek";
import { HardRedirect } from "@/components/hard-redirect";
import { browseSectionHrefWithSearch } from "@/lib/ui/dismiss";

export default async function BrowseProfilePeekPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<BrowseProfileSearchParams>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const section = browseSectionHrefWithSearch(id, query);
  // Soft-nav to /browse/filter|results is intercepted as a profile id; force a real load.
  if (section) return <HardRedirect href={section} />;
  return (
    <ProfilePeek>
      <BrowseProfileView params={params} searchParams={searchParams} />
    </ProfilePeek>
  );
}
