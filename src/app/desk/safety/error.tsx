"use client";

import { DeskLane } from "@/app/desk/desk-lane";
import { btnGhost } from "@/lib/ui/classes";

export default function SafetyError({ retry }: { retry: () => void }) {
  return (
    <section className="desk-panel">
      <DeskLane kind="cases" />
      <header className="desk-panel-head">
        <div><p className="browse-kicker">Safety</p><h2>Reports</h2></div>
      </header>
      <p className="desk-empty" role="alert">Could not load safety reports.</p>
      <button type="button" className={btnGhost} onClick={retry}>Try again</button>
    </section>
  );
}
