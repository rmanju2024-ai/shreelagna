export default function NewProfileLoading() {
  return (
    <div className="page-head-panel atelier" aria-busy="true" aria-live="polite">
      <p className="text-xs uppercase tracking-[0.2em] text-[var(--accent)]">Create profile</p>
      <h1 className="mt-2 font-[family-name:var(--font-british)] text-4xl">Opening…</h1>
      <p className="mt-2 text-sm text-[var(--muted)]">Preparing your album. This is usually a moment.</p>
    </div>
  );
}
