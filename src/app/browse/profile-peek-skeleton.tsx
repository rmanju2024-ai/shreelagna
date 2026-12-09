/** Instant premium shell while the soft profile peek streams in. */
export function ProfilePeekSkeleton() {
  return (
    <div className="pv-shell pv-peek-skeleton" aria-busy="true" aria-live="polite">
      <div className="pv-peek-skeleton-hero" aria-hidden />
      <div className="pv-peek-skeleton-copy">
        <p className="pv-peek-skeleton-kicker">Opening profile</p>
        <span className="pv-peek-skeleton-line is-title" aria-hidden />
        <span className="pv-peek-skeleton-line" aria-hidden />
        <span className="pv-peek-skeleton-line is-short" aria-hidden />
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
