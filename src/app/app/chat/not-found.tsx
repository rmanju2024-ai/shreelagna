import Link from "next/link";
import { btnGhost, btnPrimary } from "@/lib/ui/classes";

/** Chat-local 404 — never strand Inbox on the site-wide butterfly page. */
export default function ChatNotFound() {
  return (
    <section className="wc-welcome" aria-label="Chat unavailable">
      <div>
        <h2>This conversation isn’t available</h2>
        <p>It may have closed, or Inbox needs a fresh open after the phone slept.</p>
        <div className="wc-welcome-actions">
          <Link href="/app/chat" className={btnPrimary}>
            Back to Inbox
          </Link>
          <Link href="/app" className={btnGhost}>
            Home
          </Link>
        </div>
      </div>
    </section>
  );
}
