import { InnerShell as PageShell } from "@/components/chrome-layout";

/** Quiet wait — no “Opening Discover” popup. */
export function BrowseLoadingPanel() {
  return (
    <div className="sx-stage" aria-busy="true" aria-live="polite">
      <header className="sx-hero is-house is-thin">
        <div className="sx-hero-copy">
          <p className="sx-eyebrow">Search</p>
          <h1>Discover</h1>
        </div>
      </header>
      <span className="sr-only">Loading matches</span>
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
