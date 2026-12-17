"use client";

import { useEffect } from "react";
import { unstable_rethrow } from "next/navigation";
import { recoverFromResumeFault } from "@/lib/ui/resume-recovery";

export default function ProfileRouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  unstable_rethrow(error);

  useEffect(() => {
    if (recoverFromResumeFault(error)) return;
    console.error("[profile-route-error]", error.digest ?? error.message);
  }, [error]);

  return (
    <div className="gz-state">
      <div className="gz-state-card">
        <h1>Could not open this page</h1>
        <p>Please try again. Your saved profile is still on file.</p>
        <div className="gz-state-actions" style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap", justifyContent: "center", width: "100%" }}>
          <button type="button" className="btn-3d btn-3d-maroon" onClick={reset}>
            Try again
          </button>
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- full reload clears a broken page */}
          <a href="/" className="btn-3d btn-3d-ivory">
            Home
          </a>
        </div>
      </div>
    </div>
  );
}
