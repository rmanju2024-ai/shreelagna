"use client";

import Link from "next/link";
import { startNavProgress } from "@/lib/nav/progress";

export function HomeAddAnother() {
  return (
    <div className="home-invite-actions home-family-cta">
      <Link href="/app/profiles/new" prefetch={false} className="btn-jewel" onClick={() => startNavProgress()}>
        Add another
      </Link>
    </div>
  );
}
