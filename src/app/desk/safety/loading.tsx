export default function SafetyLoading() {
  return (
    <section className="desk-panel" aria-busy="true">
      <header className="desk-panel-head">
        <div><p className="browse-kicker">Safety</p><h2>Reports</h2></div>
      </header>
      <p className="desk-empty" role="status">Loading safety reports…</p>
    </section>
  );
}
