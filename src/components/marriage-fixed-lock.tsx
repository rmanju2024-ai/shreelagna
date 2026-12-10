import Link from "next/link";
import { marriageFixedAccessCopy, type MarriageFixedSurface } from "@/lib/profile/visibility";
import { btnGhost, btnPrimary } from "@/lib/ui/classes";

export function MarriageFixedLock({
  surface,
  homeHref = "/app",
  accountHref = "/app/account",
}: {
  surface: MarriageFixedSurface;
  homeHref?: string;
  accountHref?: string;
}) {
  const copy = marriageFixedAccessCopy();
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
          <Link href={accountHref} className={btnGhost}>
            Account
          </Link>
        </p>
      </header>
    </div>
  );
}
