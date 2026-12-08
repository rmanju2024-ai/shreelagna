import { HouseCrest } from "@/components/house-crest";

/** Main pane while Inbox chats resolve — keep it clear; avoid a blank “pick a match” flash. */
export default function Loading() {
  return (
    <section className="wc-welcome wc-loading-welcome is-inbox" aria-live="polite" role="status">
      <div className="wc-loading-crest" aria-hidden>
        <HouseCrest />
      </div>
      <div>
        <p className="browse-kicker">Inbox</p>
        <h2>Opening chats</h2>
        <p>Loading accepted conversations. This usually takes a moment.</p>
      </div>
      <div className="wc-loading-bar" aria-hidden>
        <i />
      </div>
    </section>
  );
}