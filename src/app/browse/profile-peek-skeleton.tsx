import { BrandCrest } from "@/components/brand-crest";

/** Instant premium shell while the soft profile peek streams in. */
export function ProfilePeekSkeleton() {
  return (
    <div className="pv-shell pv-peek-skeleton" aria-busy="true">
      <div className="pv-peek-skeleton-hero">
        <div className="pv-peek-skeleton-status" role="status" aria-live="polite">
          <span className="pv-peek-skeleton-crest" aria-hidden>
            <BrandCrest />
          </span>
          <p className="pv-peek-skeleton-title">Opening this profile…</p>
          <p className="pv-peek-skeleton-note">Please wait a moment</p>
        </div>
      </div>
      <div className="pv-peek-skeleton-copy" aria-hidden>
        <span className="pv-peek-skeleton-line is-title" />
        <span className="pv-peek-skeleton-line" />
        <span className="pv-peek-skeleton-line is-short" />
      </div>
      <div className="pv-peek-skeleton-grid" aria-hidden>
        <i />
        <i />
        <i />
        <i />
      </div>
    </div>
  );
}
