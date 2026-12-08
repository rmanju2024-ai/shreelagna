import { HouseCrest } from "@/components/house-crest";
import { InnerShell as PageShell } from "@/components/chrome-layout";

/** Single premium wait panel — no duplicate “preparing” copy. */
export function BrowseLoadingPanel() {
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

/** Route-level wait (full refresh / segment navigation). */
export default function BrowseLoading() {
  return (
    <PageShell>
      <BrowseLoadingPanel />
    </PageShell>
  );
}
