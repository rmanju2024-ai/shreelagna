import "@/app/search-modern.css";
import { DiscoverScrollKeeper } from "@/app/browse/discover-scroll-keeper";
import { redirectHouseFromMemberSurface } from "@/lib/profile/member-surface";

export default async function BrowseLayout({
  children,
  modal,
}: {
  children: React.ReactNode;
  modal: React.ReactNode;
}) {
  await redirectHouseFromMemberSurface();
  return (
    <DiscoverScrollKeeper>
      {children}
      {modal}
    </DiscoverScrollKeeper>
  );
}
