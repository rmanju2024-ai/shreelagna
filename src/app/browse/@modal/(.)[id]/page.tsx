import { BrowseProfileView, type BrowseProfileSearchParams } from "@/app/browse/browse-profile-view";
import { ProfilePeek } from "@/app/browse/profile-peek";
import { browseSectionHref } from "@/lib/ui/dismiss";
import { redirect } from "next/navigation";

export default async function BrowseProfilePeekPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<BrowseProfileSearchParams>;
}) {
  const { id } = await params;
  const section = browseSectionHref(id);
  if (section) redirect(section);
  return (
    <ProfilePeek>
      <BrowseProfileView params={params} searchParams={searchParams} />
    </ProfilePeek>
  );
}
