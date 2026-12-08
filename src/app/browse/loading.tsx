import { HouseCrest } from "@/components/house-crest";

/** Shown while Discover matches load — one clear wait, no duplicate copy. */
export default function BrowseLoading() {
  return (
    <div className="sx-stage discover-loading" aria-busy="true" aria-live="polite">
      <section className="discover-loading-panel" role="status">
        <span className="discover-loading-crest" aria-hidden>
          <HouseCrest />
        </span>
        <div className="discover-loading-copy">
          <p className="discover-loading-kicker">Discover</p>
          <h2>Finding matches</h2>
          <p>Checking compatibility and photo privacy. This usually takes a moment.</p>
        </div>
        <div className="discover-loading-bar" aria-hidden>
          <i />
        </div>
      </section>
    </div>
  );
}
