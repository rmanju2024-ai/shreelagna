"use client";

import Link from "next/link";
import { useEffect } from "react";
import { isNextNavigationError } from "@/lib/next/navigation-error";
import { btnGhost, btnPrimary } from "@/lib/ui/classes";
import { recoverFromResumeFault } from "@/lib/ui/resume-recovery";

export default function ChatError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    if (isNextNavigationError(error)) return;
    if (recoverFromResumeFault(error)) return;
    console.error("[inbox-error]", error.digest ?? error.message);
  }, [error]);

  if (isNextNavigationError(error)) throw error;

  return (
    <section className="wc-welcome" aria-label="Inbox error" role="alert">
      <div>
        <h2>Inbox needs a moment</h2>
        <p>Couldn’t open your conversations just now. Try again — your messages are safe.</p>
        <div className="wc-welcome-actions">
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
