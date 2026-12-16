"use client";

import Link from "next/link";
import { useEffect } from "react";
import { isNextNavigationError } from "@/lib/next/navigation-error";
import { recoverFromResumeFault, retryAfterError } from "@/lib/ui/resume-recovery";

export default function RouteError({ error }: { error: Error & { digest?: string }; reset?: () => void }) {
  useEffect(() => {
    if (isNextNavigationError(error)) return;
    if (recoverFromResumeFault(error)) return;
    console.error("[route-error]", error.digest ?? error.message);
    return retryAfterError();
  }, [error]);

  if (isNextNavigationError(error)) throw error;

  return (
    <div className="gz-state">
      <div className="gz-state-card">
        <span className="gz-emoji" aria-hidden>🦋</span>
        <h1>Something fluttered off</h1>
        <p>That page hit a snag. Try again — your data is safe.</p>
        <div className="gz-state-actions" style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap", justifyContent: "center", width: "100%" }}>
          <button type="button" className="btn-3d btn-3d-maroon" onClick={() => window.location.reload()}>Try again</button>
          <Link href="/browse" className="btn-3d btn-3d-ivory">Go to Search</Link>
        </div>
      </div>
    </div>
  );
}
