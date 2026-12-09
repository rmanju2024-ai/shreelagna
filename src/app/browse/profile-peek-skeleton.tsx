/** Instant premium shell while the soft profile peek streams in. */
export function ProfilePeekSkeleton() {
  return (
    <div className="pv-shell pv-peek-skeleton" aria-busy="true" aria-live="polite">
      <div className="pv-peek-skeleton-hero" aria-hidden>
        <div className="pv-peek-skeleton-status">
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
