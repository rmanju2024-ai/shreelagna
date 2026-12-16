"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { readProfileNeighbours } from "@/lib/ui/profile-trail";

type Neighbours = ReturnType<typeof readProfileNeighbours>;

const BLOCKED = "input, textarea, select, button, a, video, audio, [data-no-swipe], .pv-lightbox, [role=dialog]";

/** Swipe left/right moves to the next/previous profile in the list the member came from. */
export function ProfileSwipe({ profileId, disabled = false }: { profileId: string; disabled?: boolean }) {
  const router = useRouter();
  const [near, setNear] = useState<Neighbours>(null);

  useEffect(() => {
    setNear(readProfileNeighbours(profileId));
  }, [profileId]);

  useEffect(() => {
    if (!near || disabled) return;
    let startX = 0;
    let startY = 0;
    let tracking = false;

    const go = (href: string | null) => {
      if (!href) return;
      router.replace(href, { scroll: true });
    };
    const onStart = (event: TouchEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      tracking = event.touches.length === 1 && !target?.closest(BLOCKED);
      startX = event.touches[0]?.clientX ?? 0;
      startY = event.touches[0]?.clientY ?? 0;
    };
    const onEnd = (event: TouchEvent) => {
      if (!tracking) return;
      tracking = false;
      const touch = event.changedTouches[0];
      if (!touch) return;
      const dx = touch.clientX - startX;
      const dy = touch.clientY - startY;
      if (Math.abs(dx) < 80 || Math.abs(dx) < Math.abs(dy) * 1.6) return;
      go(dx < 0 ? near.next : near.prev);
    };
    const onKey = (event: KeyboardEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest("input, textarea, select, [contenteditable]")) return;
      if (event.key === "ArrowRight") go(near.next);
      if (event.key === "ArrowLeft") go(near.prev);
    };

    document.addEventListener("touchstart", onStart, { passive: true });
    document.addEventListener("touchend", onEnd, { passive: true });
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("touchstart", onStart);
      document.removeEventListener("touchend", onEnd);
      window.removeEventListener("keydown", onKey);
    };
  }, [near, disabled, router]);

  if (!near) return null;
  return (
    <div className="pv-swipe" role="group" aria-label="Browse profiles">
      <button
        type="button"
        className="pv-swipe-btn"
        disabled={!near.prev}
        aria-label="Previous profile"
        onClick={() => near.prev && router.replace(near.prev, { scroll: true })}
      >
        ‹
      </button>
      <span className="pv-swipe-count">{`${near.index + 1} of ${near.total}`}</span>
      <button
        type="button"
        className="pv-swipe-btn"
        disabled={!near.next}
        aria-label="Next profile"
        onClick={() => near.next && router.replace(near.next, { scroll: true })}
      >
        ›
      </button>
    </div>
  );
}
