"use client";

import { useEffect } from "react";
import { btnGhost, btnPrimary } from "@/lib/ui/classes";

/** Next 16 passes both reset (clear) and retry (refresh + clear). Prefer retry. */
export default function DeskError({
  error,
  reset,
  retry,
}: {
  error: Error & { digest?: string };
  reset?: () => void;
  retry?: () => void;
}) {
  useEffect(() => {
    console.error("Desk view failed", error);
  }, [error]);

  function recover() {
    (retry ?? reset)?.();
  }

  return (
    <section className="desk-panel">
      <h2>This Desk view could not load</h2>
      <p className="desk-empty" role="alert">
        Retry this view or switch to another queue. If you were saving, check the latest status before submitting again.
      </p>
      {error?.message ? (
        <p className="desk-ticket-meta" role="status">
          {error.digest ? `Ref ${error.digest}. ` : ""}
          {error.message}
        </p>
      ) : null}
      <div className="desk-media-actions">
        <button type="button" className={btnPrimary} onClick={recover}>
          Try again
        </button>
        <a className={btnGhost} href="/desk/profiles">
          Open Queue
        </a>
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- full reload clears a broken page */}
        <a className={btnGhost} href="/desk/tickets">
          Open Cases
        </a>
      </div>
    </section>
  );
}
