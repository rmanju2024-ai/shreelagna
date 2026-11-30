export function DeskPaneFallback() {
  return (
    <div className="desk-panel desk-pane-loading" aria-busy="true">
      <p className="browse-kicker">Staff desk</p>
      <p className="desk-empty">Opening…</p>
    </div>
  );
}
