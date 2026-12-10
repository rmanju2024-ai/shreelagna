import { Suspense } from "react";
import "@/app/search-modern.css";
import { redirectHouseFromMemberSurface } from "@/lib/profile/member-surface";

/** Discover streams immediately; staff redirect runs beside the page, not in front of it. */
export default function BrowseLayout({
  children,
  modal,
}: {
  children: React.ReactNode;
  modal: React.ReactNode;
}) {
  return (
    <>
      <Suspense fallback={null}>
        <BrowseHouseGate />
      </Suspense>
      {children}
      {modal}
    </>
  );
}

async function BrowseHouseGate() {
  await redirectHouseFromMemberSurface();
  return null;
}
