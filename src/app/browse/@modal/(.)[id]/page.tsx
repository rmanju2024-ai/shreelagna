import { BrowseProfileView } from "@/app/browse/browse-profile-view";
import { ProfilePeek } from "@/app/browse/profile-peek";
import { browseSectionHref } from "@/lib/ui/dismiss";
import { redirect } from "next/navigation";

export default async function BrowseProfilePeekPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; sent?: string; contact?: string; wa?: string; safety?: string; from?: string; preview?: string }>;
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
