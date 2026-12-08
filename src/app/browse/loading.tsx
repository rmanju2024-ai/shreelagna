import { HouseCrest } from "@/components/house-crest";

/** Shown while Discover matches load — keep it light; fake card grids make waits feel longer. */
export default function BrowseLoading() {
  return (
    <div className="sx-stage discover-loading" aria-busy="true" aria-live="polite">
      <header className="sx-hero is-house discover-loading-hero">
        <div className="sx-hero-copy">
          <p className="sx-eyebrow">Search</p>
          <h1>Find your match</h1>
          <p className="sx-hero-sub">Preparing profiles for you…</p>
        </div>
      </header>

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
