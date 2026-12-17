"use client";

import { useEffect } from "react";
import { DeskLane } from "@/app/desk/desk-lane";
import { btnGhost, btnPrimary } from "@/lib/ui/classes";

export default function SafetyError({
  error,
  reset,
  retry,
}: {
  error: Error & { digest?: string };
  reset?: () => void;
  retry?: () => void;
}) {
  useEffect(() => {
    console.error("Desk safety view failed", error);
  }, [error]);

  function recover() {
    (retry ?? reset)?.();
  }

  return (
    <section className="desk-panel">
      <DeskLane kind="cases" />
      <header className="desk-panel-head">
        <div>
          <p className="browse-kicker">Safety</p>
          <h2>Reports</h2>
        </div>
      </header>
      <p className="desk-empty" role="alert">
        Could not load safety reports.
      </p>
      <div className="desk-media-actions">
        <button type="button" className={btnPrimary} onClick={recover}>
          Try again
        </button>
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- full reload clears a broken page */}
        <a className={btnGhost} href="/desk/tickets">
          Open Cases
        </a>
      </div>
    </section>
  );
}
