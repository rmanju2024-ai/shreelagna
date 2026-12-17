"use client";

import { useMounted } from "@/lib/ui/use-mounted";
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
  const ready = useMounted();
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
