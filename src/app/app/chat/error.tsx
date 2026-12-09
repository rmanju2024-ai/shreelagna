"use client";

import Link from "next/link";
import { useEffect } from "react";
import { btnGhost, btnPrimary } from "@/lib/ui/classes";

function isNextNavigationError(error: Error & { digest?: string }) {
  return String(error?.digest ?? "").startsWith("NEXT_");
}

/** Inbox-local recovery — keep members in chat instead of the global butterfly page. */
export default function ChatError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    if (isNextNavigationError(error)) return;
    console.error("[inbox-error]", error.digest ?? error.message);
  }, [error]);

  if (isNextNavigationError(error)) throw error;

  return (
    <section className="wc-welcome" aria-label="Inbox error" role="alert">
      <div>
        <h2>Inbox needs a moment</h2>
        <p>Couldn’t open your conversations just now. Try again — your messages are safe.</p>
        <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap", justifyContent: "center" }}>
          <button type="button" className={btnPrimary} onClick={reset}>
            Try again
          </button>
          <Link href="/app" className={btnGhost}>
            Go to Home
          </Link>
        </div>
      </div>
    </section>
  );
}
