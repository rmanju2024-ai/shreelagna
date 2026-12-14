"use client";

import { useEffect } from "react";
import { isNextNavigationError } from "@/lib/next/navigation-error";

export default function ProfileRouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    if (isNextNavigationError(error)) return;
    console.error("[profile-route-error]", error.digest ?? error.message);
  }, [error]);

  if (isNextNavigationError(error)) throw error;

  return (
    <div className="gz-state">
      <div className="gz-state-card">
        <h1>Could not open this profile</h1>
        <p>Editing hit a snag. Your saved details are still on file.</p>
        <div className="gz-state-actions" style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap", justifyContent: "center", width: "100%" }}>
          <button type="button" className="btn-3d btn-3d-maroon" onClick={reset}>
            Try again
          </button>
          <a href="/" className="btn-3d btn-3d-ivory">
            Home
          </a>
        </div>
      </div>
    </div>
  );
}
