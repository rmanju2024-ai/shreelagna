"use client";

import { btnGhost } from "@/lib/ui/classes";

export default function DeskError({ retry }: { retry: () => void }) {
  return (
    <section className="desk-panel">
      <h2>This Desk view could not load</h2>
      <p className="desk-empty" role="alert">Retry this view or switch to another queue. If you were saving, check the latest status before submitting again.</p>
      <button type="button" className={btnGhost} onClick={retry}>Try again</button>
    </section>
  );
}
