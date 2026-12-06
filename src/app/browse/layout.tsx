import "@/app/search-modern.css";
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
    <>
      {children}
      {modal}
    </>
  );
}
