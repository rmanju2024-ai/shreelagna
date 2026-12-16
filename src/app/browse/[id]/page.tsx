import { BrowseProfileView, type BrowseProfileSearchParams } from "@/app/browse/browse-profile-view";
import { ProfilePeek } from "@/app/browse/profile-peek";
import { InnerShell as PageShell } from "@/components/chrome-layout";
import { HardRedirect } from "@/components/hard-redirect";
import { browseSectionHrefWithSearch } from "@/lib/ui/dismiss";

export default async function BrowseProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<BrowseProfileSearchParams>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const section = browseSectionHrefWithSearch(id, query);
  // Reserved section names must hard-navigate; soft redirect loops with the intercept route.
  if (section) return <HardRedirect href={section} />;
  return (
    <PageShell full>
      <ProfilePeek>
        <BrowseProfileView params={params} searchParams={searchParams} />
      </ProfilePeek>
    </PageShell>
  );
}
