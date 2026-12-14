import Link from "next/link";
import {
  listingLockAccessCopy,
  listingLockKind,
  type ListingLockKind,
  type ListingLockSurface,
} from "@/lib/profile/visibility";
import { btnGhost, btnPrimary } from "@/lib/ui/classes";

export function ListingLockPanel({
  kind,
  surface,
  homeHref = "/app",
  accountHref = "/app/account",
  helpHref = "/app/help?tab=help",
}: {
  kind: ListingLockKind;
  surface: ListingLockSurface;
  homeHref?: string;
  accountHref?: string;
  helpHref?: string;
}) {
  const copy = listingLockAccessCopy(kind);
  return (
    <div className="sx-stage">
      <header className="page-head-panel" role="status">
        <p className="browse-kicker">Profile status</p>
        <h1>{copy.title}</h1>
        <p className="set-lead">{copy[surface]}</p>
        <p className="browse-panel-actions">
          <Link href={homeHref} className={btnPrimary}>
            Back to Home
          </Link>
          {kind === "closed" ? (
            <Link href={helpHref} className={btnGhost}>
              Help &amp; support
            </Link>
          ) : (
            <Link href={accountHref} className={btnGhost}>
              Account
            </Link>
          )}
        </p>
      </header>
    </div>
  );
}

/** @deprecated Prefer ListingLockPanel with kind from listingLockKind(status). */
export function MarriageFixedLock({
  surface,
  homeHref = "/app",
  accountHref = "/app/account",
  status = "married",
}: {
  surface: ListingLockSurface;
  homeHref?: string;
  accountHref?: string;
  status?: string | null;
}) {
  const kind = listingLockKind(status) ?? "married";
  return <ListingLockPanel kind={kind} surface={surface} homeHref={homeHref} accountHref={accountHref} />;
}
