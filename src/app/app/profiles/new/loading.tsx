export default function NewProfileLoading() {
  return (
    <div className="page-head-panel atelier" aria-busy="true" aria-live="polite">
      <p className="atelier-kicker">Create profile</p>
      <h1 className="mt-2 font-[family-name:var(--font-british)] text-4xl">Opening…</h1>
      <p className="atelier-lede">Preparing your album. This is usually a moment.</p>
    </div>
  );
}
