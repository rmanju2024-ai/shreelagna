"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

/** Let the busy panel paint before a heavy upload or watermark starts. */
export function yieldToPaint() {
  return new Promise<void>((resolve) => {
    requestAnimationFrame(() => {
      window.setTimeout(resolve, 40);
    });
  });
}

export function MediaBusy({ label }: { label: string | null }) {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  if (!label || !ready) return null;
  return createPortal(
    <div className="media-busy" role="status" aria-live="assertive">
      <div className="media-busy-card">
        <span className="media-busy-spin" aria-hidden />
        <strong>{label}</strong>
        <p>Please keep this page open.</p>
      </div>
    </div>,
    document.body,
  );
}
