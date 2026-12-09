import { InnerShell as PageShell } from "@/components/chrome-layout";
import { BrandCrest } from "@/components/brand-crest";

/** Hard-nav wait for `/browse/[id]` — same heart + copy as the soft peek. */
export default function BrowseProfileLoading() {
  return (
    <PageShell>
      <div className="pv-hard-loading" aria-busy="true" aria-live="polite">
        <div className="pv-hard-loading-card" role="status">
          <span className="pv-hard-loading-crest" aria-hidden>
            <BrandCrest />
          </span>
          <p className="pv-hard-loading-title">Opening this profile…</p>
          <p className="pv-hard-loading-note">Please wait a moment</p>
        </div>
      </div>
    </PageShell>
  );
}
